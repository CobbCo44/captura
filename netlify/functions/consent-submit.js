/**
 * Saves a signed consent form. Public: customers call it from the scan page.
 *
 * Everything is re-checked here against the exact form version the customer
 * read. The signature and license photo go to a private bucket that only the
 * server can reach. Nothing here touches contacts or marketing.
 */

import { getSupabase } from './lib/stripe-billing.js'
import {
  CONSENT_BUCKET, ESIGN_TEXT, detailsProblem, answersProblem, initialsProblem,
  cleanAnswers, cleanInitials, phoneDigits,
} from '../../src/lib/consentForm.js'

const headers = { 'Content-Type': 'application/json' }
const reply = (status, body) => new Response(JSON.stringify(body), { status, headers })
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
// A customer who opened the form just before the shop edited it can still finish
const OLD_VERSION_GRACE_MS = 2 * 60 * 60 * 1000

function decodeImage(dataUrl, type, maxBytes) {
  const prefix = `data:image/${type};base64,`
  if (typeof dataUrl !== 'string' || !dataUrl.startsWith(prefix)) return null
  const buf = Buffer.from(dataUrl.slice(prefix.length), 'base64')
  if (buf.length < 100 || buf.length > maxBytes) return null
  const magic = type === 'jpeg' ? [0xff, 0xd8, 0xff] : [0x89, 0x50, 0x4e, 0x47]
  return magic.every((b, i) => buf[i] === b) ? buf : null
}

export default async (req) => {
  if (req.method !== 'POST') return new Response('Method not allowed', { status: 405 })
  const supabase = getSupabase()
  if (!supabase) return reply(500, { error: 'Server misconfigured' })

  try {
    const body = await req.json()
    const { id, brand_id: brandId, version, details } = body
    if (!UUID.test(id || '') || !UUID.test(brandId || '') || !Number.isInteger(version)) {
      return reply(400, { error: 'Something is missing. Close the form and try again.' })
    }

    // Flash days put a lot of customers on one wifi, so this is generous
    const ip = req.headers.get('x-nf-client-connection-ip') || 'unknown'
    const since = new Date(Date.now() - 10 * 60 * 1000).toISOString()
    const { count } = await supabase.from('rate_limits').select('*', { count: 'exact', head: true })
      .eq('ip_address', ip).eq('source_type', 'consent').gte('created_at', since)
    if (count >= 25) return reply(429, { error: 'Too many forms from this connection. Try again in a few minutes.' })
    await supabase.from('rate_limits').insert({ ip_address: ip, source_type: 'consent' })

    // A retry after a dropped connection: it's already saved
    const { data: existing } = await supabase.from('consent_records').select('brand_id, signed_at').eq('id', id).maybeSingle()
    if (existing) {
      return existing.brand_id === brandId
        ? reply(200, { success: true, signed_at: existing.signed_at })
        : reply(400, { error: 'Close the form and try again.' })
    }

    const { data: form } = await supabase.from('consent_forms')
      .select('enabled, version, updated_at').eq('brand_id', brandId).maybeSingle()
    if (!form?.enabled) return reply(400, { error: 'This shop is not taking consent forms right now.' })
    if (version !== form.version && Date.now() - new Date(form.updated_at).getTime() > OLD_VERSION_GRACE_MS) {
      return reply(409, { error: 'The shop updated this form. Reload the page and fill it out again.' })
    }
    const { data: signedForm } = await supabase.from('consent_form_versions')
      .select('content, require_id_photo').eq('brand_id', brandId).eq('version', version).maybeSingle()
    if (!signedForm) return reply(409, { error: 'The shop updated this form. Reload the page and fill it out again.' })
    const { content } = signedForm

    const problem = detailsProblem(details)
      || answersProblem(content, body.answers)?.text
      || initialsProblem(content, body.initials)?.text
    if (problem) return reply(400, { error: problem })
    const signatureName = String(body.signature_name || '').trim().slice(0, 160)
    if (!signatureName || body.esign !== true) return reply(400, { error: 'Type your name and agree to sign electronically.' })

    const signature = decodeImage(body.signature, 'png', 500 * 1024)
    if (!signature) return reply(400, { error: 'Your signature did not come through. Please sign again.' })
    const photo = body.id_photo ? decodeImage(body.id_photo, 'jpeg', 3.5 * 1024 * 1024) : null
    if (signedForm.require_id_photo && !photo) return reply(400, { error: 'Your license photo did not come through. Please take it again.' })

    const signaturePath = `${brandId}/${id}/signature.png`
    const photoPath = photo && signedForm.require_id_photo ? `${brandId}/${id}/id.jpg` : null
    const bucket = supabase.storage.from(CONSENT_BUCKET)
    const uploads = await Promise.all([
      bucket.upload(signaturePath, signature, { contentType: 'image/png', upsert: true }),
      photoPath ? bucket.upload(photoPath, photo, { contentType: 'image/jpeg', upsert: true }) : { error: null },
    ])
    // Don't leave a license photo behind, unless a duplicate request saved the record
    const cleanUp = async () => {
      const { data: saved } = await supabase.from('consent_records').select('id').eq('id', id).maybeSingle()
      if (!saved) await bucket.remove([signaturePath, photoPath].filter(Boolean))
    }
    const uploadError = uploads.find(u => u.error)?.error
    if (uploadError) {
      await cleanUp()
      throw uploadError
    }

    const signedAt = new Date().toISOString()
    const { error } = await supabase.from('consent_records').insert({
      id,
      brand_id: brandId,
      form_version: version,
      form_snapshot: { ...content, esign: ESIGN_TEXT },
      first_name: details.firstName.trim().slice(0, 80),
      last_name: details.lastName.trim().slice(0, 80),
      date_of_birth: details.dob,
      phone: phoneDigits(details.phone),
      email: details.email?.trim().toLowerCase().slice(0, 200) || null,
      answers: cleanAnswers(content, body.answers),
      initials: cleanInitials(content, body.initials),
      signature_name: signatureName,
      signature_path: signaturePath,
      id_photo_path: photoPath,
      signed_at: signedAt,
      ip_address: ip,
      user_agent: (req.headers.get('user-agent') || '').slice(0, 400),
    })
    if (error) {
      // 23505: the same form arrived twice at once, and the other one saved.
      // Both use the same file paths, so the files must stay.
      if (error.code === '23505') return reply(200, { success: true, signed_at: signedAt })
      await cleanUp()
      throw error
    }
    return reply(200, { success: true, signed_at: signedAt })
  } catch (err) {
    // Never log the form itself: it holds health answers
    console.error('consent-submit:', err.message)
    return reply(500, { error: 'Your form was not saved. Check your connection and tap Sign again.' })
  }
}
