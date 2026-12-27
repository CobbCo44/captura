import { useState, useEffect, useCallback } from 'react'
import { supabase } from '../../lib/supabase'
import { instagramHandle, instagramUrl } from '../../lib/instagram'

const BLANK = { id: null, name: '', instagram: '', style: '', photo_url: '' }
const muted = { color: 'var(--text-muted)', fontSize: '0.85rem', lineHeight: 1.55 }
const labelStyle = { display: 'block', fontSize: '0.8rem', color: 'var(--text-muted)', marginBottom: 6 }

export default function Artists({ brand }) {
  const [artists, setArtists] = useState(null)
  const [form, setForm] = useState(null) // null = closed
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const isDemo = !brand?.id || brand.id === 'demo'

  const load = useCallback(async () => {
    if (isDemo) { setArtists([]); return }
    const { data, error: e } = await supabase.from('store_artists').select('*')
      .eq('brand_id', brand.id).order('sort_order').order('created_at')
    if (e) setError('Could not load your artists. Refresh to try again.')
    setArtists(data || [])
  }, [brand?.id, isDemo])
  useEffect(() => { load() }, [load])

  const save = async (e) => {
    e.preventDefault()
    const handle = instagramHandle(form.instagram)
    if (!form.name.trim()) { setError('Enter the artist\'s name.'); return }
    if (!handle) { setError('Enter their Instagram username, like @inkbysam, or paste their profile link.'); return }
    setBusy(true)
    setError('')
    const row = { name: form.name.trim(), instagram: handle, style: form.style.trim() || null, photo_url: form.photo_url || null }
    const last = Math.max(-1, ...artists.map(a => a.sort_order))
    const { error: saveError } = form.id
      ? await supabase.from('store_artists').update(row).eq('id', form.id)
      : await supabase.from('store_artists').insert({ ...row, brand_id: brand.id, sort_order: last + 1 })
    if (saveError) setError('That didn\'t save. Try again in a moment.')
    else { setForm(null); await load() }
    setBusy(false)
  }

  const uploadPhoto = async (file) => {
    if (!file) return
    setBusy(true)
    setError('')
    try {
      const blob = await squarePhoto(file)
      const path = `${brand.id}/artist-${Date.now()}.jpg`
      const { error: uploadError } = await supabase.storage.from('product-images').upload(path, blob, { contentType: 'image/jpeg' })
      if (uploadError) throw uploadError
      const { data } = supabase.storage.from('product-images').getPublicUrl(path)
      setForm(f => ({ ...f, photo_url: data.publicUrl }))
    } catch {
      setError('That photo could not be used. Try a JPG or PNG.')
    }
    setBusy(false)
  }

  const move = async (i, by) => {
    const next = artists.slice()
    const [a] = next.splice(i, 1)
    next.splice(i + by, 0, a)
    setArtists(next.map((x, n) => ({ ...x, sort_order: n })))
    const results = await Promise.all(next.map((x, n) => (x.sort_order === n ? null : supabase.from('store_artists').update({ sort_order: n }).eq('id', x.id))))
    if (results.some(r => r?.error)) { setError('The new order didn\'t save. Try again.'); load() }
  }

  const remove = async (a) => {
    if (!window.confirm(`Remove ${a.name} from your scan page?`)) return
    const { error: e } = await supabase.from('store_artists').delete().eq('id', a.id)
    if (e) setError('That didn\'t remove. Try again in a moment.')
    load()
  }

  const small = { padding: '6px 11px', fontSize: '0.8rem' }

  return (
    <div style={{ maxWidth: 680 }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-end', gap: 14, flexWrap: 'wrap', marginBottom: 24 }}>
        <div>
          <h1 style={{ fontSize: '1.8rem', fontWeight: 700 }}>Artists</h1>
          <p style={{ ...muted, fontSize: '0.9rem', marginTop: 4 }}>Customers tap an artist and land on that artist's Instagram.</p>
        </div>
        {!form && !isDemo && <button className="btn btn-primary" onClick={() => { setForm(BLANK); setError('') }}>Add artist</button>}
      </div>

      {error && <p role="alert" style={{ color: 'var(--danger)', fontSize: '0.88rem', marginBottom: 14 }}>{error}</p>}

      {form && (
        <form onSubmit={save} className="card" style={{ padding: 22, display: 'flex', flexDirection: 'column', gap: 16, marginBottom: 20 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 16 }}>
            <Photo artist={form} size={68} />
            <label className="btn btn-secondary" style={{ cursor: 'pointer', fontSize: '0.85rem' }}>
              {form.photo_url ? 'Change photo' : 'Add photo (optional)'}
              <input type="file" accept="image/*" onChange={e => { uploadPhoto(e.target.files?.[0]); e.target.value = '' }} style={{ display: 'none' }} />
            </label>
          </div>
          <div>
            <label style={labelStyle} htmlFor="artist-name">Name</label>
            <input id="artist-name" className="input" maxLength={60} value={form.name} onChange={e => setForm({ ...form, name: e.target.value })} />
          </div>
          <div>
            <label style={labelStyle} htmlFor="artist-ig">Instagram</label>
            <input id="artist-ig" className="input" placeholder="@username or profile link" autoCapitalize="none" autoCorrect="off" value={form.instagram} onChange={e => setForm({ ...form, instagram: e.target.value })} />
          </div>
          <div>
            <label style={labelStyle} htmlFor="artist-style">Style (optional)</label>
            <input id="artist-style" className="input" maxLength={60} placeholder="Black and grey, fine line" value={form.style} onChange={e => setForm({ ...form, style: e.target.value })} />
          </div>
          <div style={{ display: 'flex', gap: 10 }}>
            <button className="btn btn-primary" disabled={busy}>{busy ? 'Working...' : 'Save artist'}</button>
            <button type="button" className="btn btn-secondary" onClick={() => { setForm(null); setError('') }}>Cancel</button>
          </div>
        </form>
      )}

      {!artists ? <p style={muted}>Loading...</p> : artists.length === 0 ? (!form && (
        <div className="card" style={{ padding: 28 }}>
          <div style={{ fontWeight: 700 }}>No artists yet</div>
          <p style={{ ...muted, margin: '6px 0 0' }}>The Artists button appears on your scan page once you add the first one.</p>
        </div>
      )) : (
        <div className="card" style={{ padding: 0, overflow: 'hidden' }}>
          {artists.map((a, i) => (
            <div key={a.id} style={{ display: 'flex', alignItems: 'center', flexWrap: 'wrap', gap: 14, padding: '14px 16px', borderTop: i ? '1px solid var(--border)' : 'none' }}>
              <Photo artist={a} size={46} />
              <div style={{ flex: '1 1 150px', minWidth: 0 }}>
                <div style={{ fontWeight: 600, fontSize: '0.95rem', overflowWrap: 'anywhere' }}>{a.name}</div>
                <div style={{ ...muted, fontSize: '0.8rem', overflowWrap: 'anywhere' }}>
                  <a href={instagramUrl(a.instagram)} target="_blank" rel="noopener noreferrer" style={{ color: 'inherit', textDecoration: 'underline' }}>@{a.instagram}</a>
                  {a.style ? ` · ${a.style}` : ''}
                </div>
              </div>
              <span style={{ display: 'flex', gap: 4 }}>
                <button className="btn btn-secondary" style={small} disabled={i === 0} onClick={() => move(i, -1)} aria-label={`Move ${a.name} up`}>↑</button>
                <button className="btn btn-secondary" style={small} disabled={i === artists.length - 1} onClick={() => move(i, 1)} aria-label={`Move ${a.name} down`}>↓</button>
                <button className="btn btn-secondary" style={small} onClick={() => { setForm({ ...BLANK, ...a, instagram: `@${a.instagram}`, style: a.style || '' }); setError(''); window.scrollTo(0, 0) }}>Edit</button>
                <button className="btn btn-secondary" style={{ ...small, color: 'var(--danger)' }} onClick={() => remove(a)}>Remove</button>
              </span>
            </div>
          ))}
        </div>
      )}
    </div>
  )
}

function Photo({ artist, size }) {
  const box = { width: size, height: size, borderRadius: '50%', flexShrink: 0 }
  return artist.photo_url
    ? <img src={artist.photo_url} alt="" style={{ ...box, objectFit: 'cover' }} />
    : <div aria-hidden="true" style={{ ...box, display: 'flex', alignItems: 'center', justifyContent: 'center', background: 'var(--bg-card-hover)', fontWeight: 700, fontSize: size * 0.38 }}>{artist.name.trim()[0]?.toUpperCase() || '+'}</div>
}

// Center-crop to a small square so the list loads fast on a phone
async function squarePhoto(file) {
  const url = URL.createObjectURL(file)
  try {
    const img = new Image()
    img.src = url
    await img.decode()
    const side = Math.min(img.naturalWidth, img.naturalHeight)
    const c = document.createElement('canvas')
    c.width = c.height = 320
    c.getContext('2d').drawImage(img, (img.naturalWidth - side) / 2, (img.naturalHeight - side) / 2, side, side, 0, 0, 320, 320)
    return await new Promise((resolve, reject) => c.toBlob(b => (b ? resolve(b) : reject(new Error('empty'))), 'image/jpeg', 0.88))
  } finally {
    URL.revokeObjectURL(url)
  }
}
