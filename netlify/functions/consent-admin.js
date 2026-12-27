/**
 * The shop's side of consent forms: edit the form, search records, open one,
 * record the ID check, delete one.
 *
 * Every action needs the brand's owner AND a two-step login (aal2). Opening a
 * record is logged first; if the log can't be written, nothing is returned.
 */

import { getSupabase, authBrandOwner } from './lib/stripe-billing.js'
import { CONSENT_BUCKET, cleanContent } from '../../src/lib/consentForm.js'

const headers = { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' }
const reply = (status, body) => new Response(JSON.stringify(body), { status, headers })
const LINK_SECONDS = 300
const PAGE = 50

// Only called after authBrandOwner has verified the token with Supabase
function hasTwoStep(req) {
  try {
    const token = req.headers.get('authorization').replace(/^Bearer\s+/i, '')
    return JSON.parse(Buffer.from(token.split('.')[1], 'base64url').toString()).aal === 'aal2'
  } catch {
    return false
  }
}

export default async (req) => {
  if (req.method !== 'POST') return new Response('Method not allowed', { status: 405 })
  const supabase = getSupabase()
  if (!supabase) return reply(500, { error: 'Server misconfigured' })

  try {
    const body = await req.json()
    const brandId = body.brand_id
    const auth = await authBrandOwner(supabase, req, brandId)
    if (auth.error) return reply(401, { error: auth.error })
    if (!hasTwoStep(req)) return reply(403, { error: 'Two-step login is required.', twoStep: true })
    if (auth.brand.business_type !== 'storefront') return reply(400, { error: 'Consent forms are for storefronts.' })

    const log = async (action, recordId = null) => {
      const { error } = await supabase.from('consent_access_log')
        .insert({ brand_id: brandId, record_id: recordId, user_id: auth.user.id, action })
      if (error) throw error
    }
    const getRecord = async () => {
      const { data, error } = await supabase.from('consent_records').select('*')
        .eq('id', body.record_id).eq('brand_id', brandId).maybeSingle()
      if (error) throw error
      return data
    }

    if (body.action === 'get_form') {
      const { data, error } = await supabase.from('consent_forms').select('*').eq('brand_id', brandId).maybeSingle()
      if (error) throw error
      return reply(200, { form: data })
    }

    if (body.action === 'save_form') {
      const { content, error: problem } = cleanContent(body.content)
      if (problem) return reply(400, { error: problem })
      const years = body.retention_years ? Number(body.retention_years) : null
      if (years !== null && !(Number.isInteger(years) && years >= 1 && years <= 25)) return reply(400, { error: 'Pick how long to keep signed forms.' })
      const enabled = body.enabled === true
      if (enabled && !years) return reply(400, { error: 'Pick how long to keep signed forms before turning this on.' })
      const requirePhoto = body.require_id_photo !== false

      // The newest saved wording decides the next version number
      const { data: last, error: lastError } = await supabase.from('consent_form_versions')
        .select('version, content, require_id_photo').eq('brand_id', brandId)
        .order('version', { ascending: false }).limit(1).maybeSingle()
      if (lastError) throw lastError
      const { data: current } = await supabase.from('consent_forms').select('updated_at').eq('brand_id', brandId).maybeSingle()
      const same = last && last.require_id_photo === requirePhoto && sameContent(last.content, content)
      const version = same ? last.version : (last?.version || 0) + 1
      if (!same) {
        const { error } = await supabase.from('consent_form_versions')
          .insert({ brand_id: brandId, version, content, require_id_photo: requirePhoto })
        if (error) throw error
      }
      const { data: form, error } = await supabase.from('consent_forms').upsert({
        brand_id: brandId, enabled, require_id_photo: requirePhoto, retention_years: years, version, content,
        // updated_at marks when the wording last changed, not every save
        updated_at: same && current ? current.updated_at : new Date().toISOString(),
      }).select().single()
      if (error) throw error
      await log(enabled ? 'form_saved_on' : 'form_saved_off')
      return reply(200, { form })
    }

    if (body.action === 'list') {
      const page = Math.max(0, Number(body.page) || 0)
      let query = supabase.from('consent_records')
        .select('id, first_name, last_name, signed_at, id_photo_path, id_checked_at', { count: 'exact' })
        .eq('brand_id', brandId)
      // Each word must match the first or last name
      const words = String(body.search || '').replace(/[^\p{L}\p{N}\s'-]/gu, ' ').trim().split(/\s+/).filter(Boolean).slice(0, 4)
      for (const w of words) query = query.or(`first_name.ilike."%${w}%",last_name.ilike."%${w}%"`)
      const { data, count, error } = await query.order('signed_at', { ascending: false }).range(page * PAGE, page * PAGE + PAGE - 1)
      if (error) throw error
      return reply(200, {
        total: count || 0,
        pageSize: PAGE,
        records: data.map(({ id_photo_path: photo, ...r }) => ({ ...r, has_photo: !!photo })),
      })
    }

    if (body.action === 'view') {
      const record = await getRecord()
      if (!record) return reply(404, { error: 'That record no longer exists.' })
      await log('viewed', record.id)
      const bucket = supabase.storage.from(CONSENT_BUCKET)
      const link = async (path) => {
        if (!path) return null
        const { data, error } = await bucket.createSignedUrl(path, LINK_SECONDS)
        if (error) throw error
        return data.signedUrl
      }
      const [signatureUrl, photoUrl] = await Promise.all([link(record.signature_path), link(record.id_photo_path)])
      const { signature_path: _s, id_photo_path: _p, ...rest } = record
      return reply(200, { record: rest, signatureUrl, photoUrl })
    }

    if (body.action === 'check_id') {
      const name = String(body.checked_by || '').trim().slice(0, 80)
      if (!name) return reply(400, { error: 'Enter the name of the person who checked the ID.' })
      const { data, error } = await supabase.from('consent_records')
        .update({ id_checked_at: new Date().toISOString(), id_checked_by: name })
        .eq('id', body.record_id).eq('brand_id', brandId).is('id_checked_at', null)
        .select('id_checked_at, id_checked_by').maybeSingle()
      if (error) throw error
      if (!data) return reply(409, { error: 'This ID was already checked. Reopen the record to see who did it.' })
      await log('id_checked', body.record_id)
      return reply(200, data)
    }

    if (body.action === 'delete') {
      const record = await getRecord()
      if (!record) return reply(404, { error: 'That record no longer exists.' })
      await log('deleted', record.id)
      // Files first: a record without files is visible, orphaned photos are not
      const { error: fileError } = await supabase.storage.from(CONSENT_BUCKET)
        .remove([record.signature_path, record.id_photo_path].filter(Boolean))
      if (fileError) throw fileError
      const { error } = await supabase.from('consent_records').delete().eq('id', record.id).eq('brand_id', brandId)
      if (error) throw error
      return reply(200, { success: true })
    }

    return reply(400, { error: 'Unknown action' })
  } catch (err) {
    console.error('consent-admin:', err.message)
    return reply(500, { error: 'Something went wrong. Try again in a moment.' })
  }
}

// Postgres reorders JSON keys, so compare field by field
function sameContent(a, b) {
  const flat = c => JSON.stringify([
    c.title, c.intro, c.closing,
    c.questions.map(q => [q.id, q.type, q.text, q.required]),
    c.statements.map(s => [s.id, s.text]),
  ])
  return flat(a) === flat(b)
}
