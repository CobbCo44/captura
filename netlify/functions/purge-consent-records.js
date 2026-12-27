/**
 * Daily: deletes signed consent forms, signatures and license photos once
 * they're older than the shop's own "keep for" setting.
 */

import { getSupabase } from './lib/stripe-billing.js'
import { CONSENT_BUCKET } from '../../src/lib/consentForm.js'

export const config = { schedule: '@daily' }

const CHUNK = 100
const MAX_CHUNKS = 20

export default async () => {
  const supabase = getSupabase()
  if (!supabase) return new Response('not configured', { status: 200 })

  const { data: forms, error } = await supabase.from('consent_forms')
    .select('brand_id, retention_years').not('retention_years', 'is', null)
  if (error) {
    console.error('purge-consent-records:', error.message)
    return new Response('error', { status: 500 })
  }

  for (const form of forms) {
    const cutoff = new Date()
    cutoff.setUTCFullYear(cutoff.getUTCFullYear() - form.retention_years)
    try {
      let removed = 0
      for (let i = 0; i < MAX_CHUNKS; i++) {
        const { data: rows, error: readError } = await supabase.from('consent_records')
          .select('id, signature_path, id_photo_path')
          .eq('brand_id', form.brand_id).lt('signed_at', cutoff.toISOString()).limit(CHUNK)
        if (readError) throw readError
        if (!rows.length) break
        const files = rows.flatMap(r => [r.signature_path, r.id_photo_path]).filter(Boolean)
        const { error: fileError } = await supabase.storage.from(CONSENT_BUCKET).remove(files)
        if (fileError) throw fileError
        const { error: logError } = await supabase.from('consent_access_log')
          .insert(rows.map(r => ({ brand_id: form.brand_id, record_id: r.id, action: 'expired' })))
        if (logError) throw logError
        const { error: deleteError } = await supabase.from('consent_records').delete().in('id', rows.map(r => r.id))
        if (deleteError) throw deleteError
        removed += rows.length
      }
      if (removed) console.log(`purge-consent-records: ${form.brand_id}: ${removed}`)
    } catch (err) {
      console.error(`purge-consent-records: ${form.brand_id}:`, err.message)
    }
  }
  return new Response('ok', { status: 200 })
}
