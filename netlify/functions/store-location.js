/**
 * Adds or removes a storefront location. Paying storefronts are billed per
 * location, so the Stripe quantity changes in the same step.
 *
 * POST { brand_id, action, ... }
 *   quote_add | quote_remove           what the monthly total would become
 *   add    { location, confirmed_total }
 *   remove { location_id, confirmed_total }
 *
 * confirmed_total (cents) is what the owner saw and agreed to. If the real
 * total differs, nothing changes and the new quote is returned instead.
 */

import { getStripe, getSupabase, authBrandOwner, baseItem, countLocations, billableLocations } from './lib/stripe-billing.js'
import { isBilledPerLocation } from '../../src/lib/billingAccess.js'

const headers = { 'Content-Type': 'application/json', 'Access-Control-Allow-Origin': '*' }
const reply = (body, status = 200) => new Response(JSON.stringify(body), { status, headers })
const clean = (v, max) => (typeof v === 'string' && v.trim() ? v.trim().slice(0, max) : null)

export default async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response(null, { status: 204, headers: { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Methods': 'POST', 'Access-Control-Allow-Headers': 'Content-Type,Authorization' } })
  }
  if (req.method !== 'POST') return new Response('Method not allowed', { status: 405 })

  const supabase = getSupabase()
  if (!supabase) return reply({ error: 'Server misconfigured' }, 500)

  try {
    const { brand_id, action, location, location_id, confirmed_total } = await req.json()
    const adding = action === 'add' || action === 'quote_add'
    if (!adding && action !== 'remove' && action !== 'quote_remove') return reply({ error: 'Unknown action' }, 400)

    const auth = await authBrandOwner(supabase, req, brand_id)
    if (auth.error) return reply({ error: auth.error }, 401)
    const { brand } = auth
    if (!isBilledPerLocation(brand)) return reply({ error: 'This account is not billed per location.' }, 400)
    if (adding && brand.subscription_status === 'past_due') {
      return reply({ error: 'Your last payment didn\'t go through. Update your card on the Billing page, then add the location.' }, 400)
    }

    const stripe = getStripe()
    if (!stripe) return reply({ error: 'Billing isn\'t available right now. Try again in a few minutes.' })
    const sub = await stripe.subscriptions.retrieve(brand.stripe_subscription_id)
    if (['canceled', 'incomplete_expired'].includes(sub.status)) {
      return reply({ error: 'This subscription has ended. Pick a plan on the Billing page first.' }, 400)
    }
    const item = baseItem(sub)
    const count = await countLocations(supabase, brand.id)
    const quantity = billableLocations(adding ? count + 1 : count - 1)
    const quote = {
      quantity,
      current_total: item.price.unit_amount * item.quantity,
      total: item.price.unit_amount * quantity,
      unit_amount: item.price.unit_amount,
      trialing: sub.status === 'trialing',
      trial_ends_at: sub.trial_end ? new Date(sub.trial_end * 1000).toISOString() : null,
    }
    if (action.startsWith('quote_')) return reply(quote)
    if (confirmed_total !== quote.total) return reply({ ...quote, needs_confirm: true })

    const setQuantity = (q) => stripe.subscriptions.update(sub.id, {
      items: [{ id: item.id, quantity: q }],
      proration_behavior: 'create_prorations',
    })

    if (adding) {
      const name = clean(location?.name, 120)
      if (!name) return reply({ error: 'Give the location a name.' }, 400)
      const { data: created, error } = await supabase.from('store_locations')
        .insert({ brand_id: brand.id, name, address: clean(location.address, 300), phone: clean(location.phone, 40) })
        .select().single()
      if (error) throw error
      try {
        if (item.quantity !== quantity) await setQuantity(quantity)
      } catch (stripeError) {
        // Never keep a location the owner isn't paying for
        await supabase.from('store_locations').delete().eq('id', created.id)
        throw stripeError
      }
      return reply({ ...quote, location: created })
    }

    const { data: target } = await supabase.from('store_locations').select('id').eq('id', location_id).eq('brand_id', brand.id).maybeSingle()
    if (!target) return reply({ error: 'That location was already removed. Refresh the page.' }, 404)
    // Lower the bill first: deleting also deletes the location's hours
    if (item.quantity !== quantity) await setQuantity(quantity)
    const { error } = await supabase.from('store_locations').delete().eq('id', target.id).eq('brand_id', brand.id)
    if (error) {
      if (item.quantity !== quantity) await setQuantity(item.quantity)
      throw error
    }
    return reply({ ...quote, removed: true })
  } catch (err) {
    console.error('store-location:', err.message)
    const detail = err?.type?.startsWith('Stripe') && err.message ? ` Stripe says: ${err.message}` : ' Try again in a moment.'
    return reply({ error: `Nothing was changed.${detail}` }, 500)
  }
}
