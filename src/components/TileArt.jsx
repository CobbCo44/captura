import { useState } from 'react'
import { supabase } from '../lib/supabase'
import { TILE_SIZES } from '../lib/tileLayout'

/**
 * Artwork and size for one scan page tile.
 * style: { image, position, bare, size }.
 * Not shown for the giveaway and video tiles, which have their own picture.
 */
export default function TileArt({ brandId, tileKey, style = {}, onChange }) {
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const set = (patch) => {
    const next = Object.fromEntries(Object.entries({ ...style, ...patch }).filter(([, v]) => v))
    onChange(Object.keys(next).length ? next : null)
  }

  const upload = async (file) => {
    if (!file) return
    setBusy(true)
    setError('')
    try {
      const { blob, ext } = await shrink(file)
      const path = `${brandId}/tile-${tileKey.replace(/[^a-z0-9-]/gi, '-')}-${Date.now()}.${ext}`
      const { error: uploadError } = await supabase.storage.from('product-images').upload(path, blob, { contentType: blob.type })
      if (uploadError) throw uploadError
      set({ image: supabase.storage.from('product-images').getPublicUrl(path).data.publicUrl })
    } catch {
      setError('That image could not be used. Try a JPG or PNG.')
    }
    setBusy(false)
  }

  const chip = (on) => ({
    padding: '7px 13px', fontSize: '0.8rem', borderRadius: 8, cursor: 'pointer', fontFamily: 'inherit', fontWeight: 600,
    background: on ? 'var(--text)' : 'transparent', color: on ? 'var(--bg)' : 'var(--text-muted)', border: '1px solid var(--border)',
  })
  const label = { fontSize: '0.78rem', color: 'var(--text-muted)', marginBottom: 7 }

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 16, padding: '4px 16px 18px 44px' }}>
      <div>
        <div style={label}>Size</div>
        <div role="group" aria-label="Tile size" style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
          {TILE_SIZES.map(z => <button key={z.id} type="button" aria-pressed={(style.size || '') === z.id} onClick={() => set({ size: z.id })} style={chip((style.size || '') === z.id)}>{z.name}</button>)}
        </div>
      </div>
      <div>
        <div style={label}>Artwork</div>
        <div style={{ display: 'flex', alignItems: 'center', gap: 12, flexWrap: 'wrap' }}>
          {style.image && <img src={style.image} alt="" style={{ width: 52, height: 52, objectFit: 'cover', borderRadius: 8, background: '#fff' }} />}
          <label className="btn btn-secondary" style={{ cursor: 'pointer', fontSize: '0.82rem', padding: '8px 14px' }}>
            {busy ? 'Uploading...' : style.image ? 'Replace' : 'Upload artwork'}
            <input type="file" accept="image/*" disabled={busy} onChange={e => { upload(e.target.files?.[0]); e.target.value = '' }} style={{ display: 'none' }} />
          </label>
          {style.image && <button type="button" onClick={() => set({ image: null, position: null, bare: null })} style={{ background: 'none', border: 'none', color: 'var(--danger)', fontSize: '0.82rem', cursor: 'pointer', fontFamily: 'inherit' }}>Remove</button>}
        </div>
        {error && <p role="alert" style={{ color: 'var(--danger)', fontSize: '0.8rem', margin: '8px 0 0' }}>{error}</p>}
      </div>
      {style.image && (
        <>
          <div>
            <div style={label}>Keep in view</div>
            <div role="group" aria-label="Keep in view" style={{ display: 'flex', gap: 6 }}>
              {[['top', 'Top'], ['', 'Middle'], ['bottom', 'Bottom']].map(([id, name]) => <button key={name} type="button" aria-pressed={(style.position || '') === id} onClick={() => set({ position: id })} style={chip((style.position || '') === id)}>{name}</button>)}
            </div>
          </div>
          <label style={{ display: 'flex', gap: 9, alignItems: 'center', fontSize: '0.84rem', cursor: 'pointer' }}>
            <input type="checkbox" checked={!!style.bare} onChange={e => set({ bare: e.target.checked })} style={{ width: 17, height: 17 }} />
            Hide the words, my artwork already says it
          </label>
        </>
      )}
    </div>
  )
}

// PNGs stay PNGs so line art keeps its clear background
async function shrink(file) {
  const url = URL.createObjectURL(file)
  try {
    const img = new Image()
    img.src = url
    await img.decode()
    const png = file.type === 'image/png'
    const draw = (max, type) => {
      const scale = Math.min(1, max / Math.max(img.naturalWidth, img.naturalHeight))
      const c = document.createElement('canvas')
      c.width = Math.round(img.naturalWidth * scale)
      c.height = Math.round(img.naturalHeight * scale)
      const ctx = c.getContext('2d')
      if (type === 'image/jpeg') { ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, c.width, c.height) }
      ctx.drawImage(img, 0, 0, c.width, c.height)
      return new Promise((resolve, reject) => c.toBlob(b => (b ? resolve(b) : reject(new Error('empty'))), type, 0.86))
    }
    if (png) {
      const blob = await draw(1000, 'image/png')
      if (blob.size < 900_000) return { blob, ext: 'png' }
    }
    return { blob: await draw(1200, 'image/jpeg'), ext: 'jpg' }
  } finally {
    URL.revokeObjectURL(url)
  }
}
