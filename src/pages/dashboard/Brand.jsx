import { useState, useEffect, useMemo } from 'react'
import { supabase } from '../../lib/supabase'
import { inkFor } from '../../lib/contrast'
import { KITS, KIT_FONTS_URL, LETTERING, getKit } from '../../lib/kits'
import { TATTOO_INDUSTRY } from '../../lib/consentForm'
import StorefrontScanPage from '../StorefrontScanPage'
import ScanPage from '../ScanPage'

const LINK_FIELDS = [
  { key: 'social_instagram', label: 'Instagram', placeholder: 'https://instagram.com/yourbrand', svg: '<svg viewBox="0 0 24 24" fill="currentColor"><path d="M12 2.163c3.204 0 3.584.012 4.85.07 3.252.148 4.771 1.691 4.919 4.919.058 1.265.069 1.645.069 4.849 0 3.205-.012 3.584-.069 4.849-.149 3.225-1.664 4.771-4.919 4.919-1.266.058-1.644.07-4.85.07-3.204 0-3.584-.012-4.849-.07-3.26-.149-4.771-1.699-4.919-4.92-.058-1.265-.07-1.644-.07-4.849 0-3.204.013-3.583.07-4.849.149-3.227 1.664-4.771 4.919-4.919 1.266-.057 1.645-.069 4.849-.069zM12 0C8.741 0 8.333.014 7.053.072 2.695.272.273 2.69.073 7.052.014 8.333 0 8.741 0 12c0 3.259.014 3.668.072 4.948.2 4.358 2.618 6.78 6.98 6.98C8.333 23.986 8.741 24 12 24c3.259 0 3.668-.014 4.948-.072 4.354-.2 6.782-2.618 6.979-6.98.059-1.28.073-1.689.073-4.948 0-3.259-.014-3.667-.072-4.947-.196-4.354-2.617-6.78-6.979-6.98C15.668.014 15.259 0 12 0zm0 5.838a6.162 6.162 0 100 12.324 6.162 6.162 0 000-12.324zM12 16a4 4 0 110-8 4 4 0 010 8zm6.406-11.845a1.44 1.44 0 100 2.881 1.44 1.44 0 000-2.881z"/></svg>' },
  { key: 'social_tiktok', label: 'TikTok', placeholder: 'https://tiktok.com/@yourbrand', svg: '<svg viewBox="0 0 24 24" fill="currentColor"><path d="M19.59 6.69a4.83 4.83 0 01-3.77-4.25V2h-3.45v13.67a2.89 2.89 0 01-2.88 2.5 2.89 2.89 0 01-2.89-2.89 2.89 2.89 0 012.89-2.89c.28 0 .54.04.79.1v-3.5a6.37 6.37 0 00-.79-.05A6.34 6.34 0 003.15 15.2a6.34 6.34 0 0010.86 4.48V13a8.28 8.28 0 005.58 2.15V11.7a4.79 4.79 0 01-3.77-1.85V6.69h3.77z"/></svg>' },
  { key: 'social_twitter', label: 'X', placeholder: 'https://x.com/yourbrand', svg: '<svg viewBox="0 0 24 24" fill="currentColor"><path d="M18.244 2.25h3.308l-7.227 8.26 8.502 11.24H16.17l-5.214-6.817L4.99 21.75H1.68l7.73-8.835L1.254 2.25H8.08l4.713 6.231zm-1.161 17.52h1.833L7.084 4.126H5.117z"/></svg>' },
  { key: 'social_facebook', label: 'Facebook', placeholder: 'https://facebook.com/yourbrand', svg: '<svg viewBox="0 0 24 24" fill="currentColor"><path d="M24 12.073c0-6.627-5.373-12-12-12s-12 5.373-12 12c0 5.99 4.388 10.954 10.125 11.854v-8.385H7.078v-3.47h3.047V9.43c0-3.007 1.792-4.669 4.533-4.669 1.312 0 2.686.235 2.686.235v2.953H15.83c-1.491 0-1.956.925-1.956 1.874v2.25h3.328l-.532 3.47h-2.796v8.385C19.612 23.027 24 18.062 24 12.073z"/></svg>' },
  { key: 'social_website', label: 'Website', placeholder: 'https://yourbrand.com', svg: '<svg viewBox="0 0 24 24" fill="currentColor"><path d="M12 2C6.48 2 2 6.48 2 12s4.48 10 10 10 10-4.48 10-10S17.52 2 12 2zm-1 17.93c-3.95-.49-7-3.85-7-7.93 0-.62.08-1.21.21-1.79L9 15v1c0 1.1.9 2 2 2v1.93zm6.9-2.54c-.26-.81-1-1.39-1.9-1.39h-1v-3c0-.55-.45-1-1-1H8v-2h2c.55 0 1-.45 1-1V7h2c1.1 0 2-.9 2-2v-.41c2.93 1.19 5 4.06 5 7.41 0 2.08-.8 3.97-2.1 5.39z"/></svg>' },
]

export default function Brand({ brand, onBrandUpdate }) {
  const [form, setForm] = useState({
    name: '',
    logo_url: '',
    logo_dark_url: '',
    logo_align: 'left',
    logo_size: 70,
    accent_hex: '#FFFFFF',
    accent_ink_hex: '#000000',
    kit: 'clean',
    kit_font: null,
    kit_bg: '#0A0A0A',
    kit_card: '#18181B',
    kit_border: '#27272A',
    kit_bg_image: '',
    social_instagram: '',
    social_tiktok: '',
    social_twitter: '',
    social_facebook: '',
    social_website: '',
    store_header_type: 'text',
    store_header_font: 'Inter',
    store_header_logo: '',
  })
  const [saving, setSaving] = useState(false)
  const [saved, setSaved] = useState(false)
  const [showPreviewModal, setShowPreviewModal] = useState(false)
  const [logoUploading, setLogoUploading] = useState(false)
  const [headerLogoUploading, setHeaderLogoUploading] = useState(false)

  const isStorefront = brand?.business_type === 'storefront'

  const fontOptions = [
    { value: 'Inter', label: 'Inter (Clean)' },
    { value: 'Oswald', label: 'Oswald (Bold)' },
    { value: 'Playfair Display', label: 'Playfair Display (Classic)' },
    { value: 'Caveat', label: 'Caveat (Handwritten)' },
    { value: 'Bebas Neue', label: 'Bebas Neue (Block)' },
    { value: 'Lora', label: 'Lora (Serif)' },
    { value: 'Righteous', label: 'Righteous (Retro)' },
    { value: 'Permanent Marker', label: 'Permanent Marker (Marker)' },
  ]
  const [products, setProducts] = useState([])
  const [previewProductId, setPreviewProductId] = useState('')
  const [promos, setPromos] = useState([])

  useEffect(() => {
    if (!brand) return
    setForm({
      name: brand.name || '',
      logo_url: brand.logo_url || '',
      logo_dark_url: brand.logo_dark_url || '',
      logo_align: brand.logo_align || 'left',
      logo_size: brand.logo_size || 70,
      accent_hex: brand.accent_hex || '#FFFFFF',
      accent_ink_hex: brand.accent_ink_hex || '#000000',
      kit: brand.kit || 'clean',
      kit_font: brand.kit_font || null,
      kit_bg: brand.kit_bg || '#0A0A0A',
      kit_card: brand.kit_card || '#18181B',
      kit_border: brand.kit_border || '#27272A',
      kit_bg_image: brand.kit_bg_image || '',
      social_instagram: brand.social_instagram || '',
      social_tiktok: brand.social_tiktok || '',
      social_twitter: brand.social_twitter || '',
      social_facebook: brand.social_facebook || '',
      social_website: brand.social_website || '',
      store_header_type: brand.store_header_type || 'text',
      store_header_font: brand.store_header_font || 'Inter',
      store_header_logo: brand.store_header_logo || '',
    })
  }, [brand])

  useEffect(() => {
    if (!supabase || !brand?.id || brand.id === 'demo') return
    supabase.from('products').select('id, name, image_urls, description, content_title, content_body, content_url, reorder_url, warranty_enabled, warranty_duration, warranty_terms')
      .eq('brand_id', brand.id).order('name').then(({ data }) => {
        if (data) setProducts(data)
        if (data?.length) setPreviewProductId(data[0].id)
      })
    supabase.from('promos').select('*').eq('brand_id', brand.id).order('created_at', { ascending: false })
      .then(({ data }) => { if (data) setPromos(data) })
  }, [brand])

  const handleAccentChange = (hex) => {
    setForm(f => ({ ...f, accent_hex: hex, accent_ink_hex: inkFor(hex) }))
  }

  // One logo. It's saved to both logo fields so every place that reads either
  // (scan pages, emails, the sidebar) shows the same image.
  const uploadLogo = async (file) => {
    if (!supabase || !brand?.id) return
    setLogoUploading(true)
    const ext = file.name.split('.').pop()
    const path = `logos/${brand.id}/logo_${Date.now()}.${ext}`
    const { error } = await supabase.storage.from('product-images').upload(path, file, { upsert: true })
    if (error) { alert(error.message); setLogoUploading(false); return }
    const { data: { publicUrl } } = supabase.storage.from('product-images').getPublicUrl(path)
    setForm(f => ({ ...f, logo_url: publicUrl, logo_dark_url: publicUrl }))
    setLogoUploading(false)
  }
  // Brands that uploaded two logos before keep the one the scan page showed
  const currentLogo = form.logo_dark_url || form.logo_url

  const uploadHeaderLogo = async (file) => {
    if (!supabase || !brand?.id) return
    setHeaderLogoUploading(true)
    const ext = file.name.split('.').pop()
    const path = `logos/${brand.id}/store_header_${Date.now()}.${ext}`
    const { error } = await supabase.storage.from('product-images').upload(path, file, { upsert: true })
    if (error) { alert(error.message); setHeaderLogoUploading(false); return }
    const { data: { publicUrl } } = supabase.storage.from('product-images').getPublicUrl(path)
    setForm(f => ({ ...f, store_header_logo: publicUrl }))
    setHeaderLogoUploading(false)
  }

  const handleSave = async (e) => {
    e.preventDefault()
    if (!supabase || !brand?.id || brand.id === 'demo') return
    setSaving(true)
    const { error } = await supabase.from('brands').update(form).eq('id', brand.id)
    if (error) { alert(error.message) }
    else {
      setSaved(true)
      setTimeout(() => setSaved(false), 2000)
      if (onBrandUpdate) onBrandUpdate({ ...brand, ...form })
    }
    setSaving(false)
  }

  const previewProduct = products.find(p => p.id === previewProductId) || null

  const previewPromo = useMemo(() => {
    return promos.find(p => p.active) || null
  }, [promos])

  const previewData = useMemo(() => ({
    product: previewProduct,
    brand: {
      name: form.name,
      logo_url: currentLogo,
      logo_dark_url: currentLogo,
      logo_align: form.logo_align,
      logo_size: form.logo_size,
      accent_hex: form.accent_hex,
      accent_ink_hex: form.accent_ink_hex,
      kit: form.kit,
      kit_font: form.kit_font,
      kit_bg: form.kit_bg,
      kit_card: form.kit_card,
      kit_border: form.kit_border,
      kit_bg_image: form.kit_bg_image,
      social_instagram: form.social_instagram,
      social_tiktok: form.social_tiktok,
      social_twitter: form.social_twitter,
      social_facebook: form.social_facebook,
      social_website: form.social_website,
    },
    promo: previewPromo,
  }), [form, previewProduct, previewPromo])
  const storefrontPreview = useMemo(() => ({ brandId: brand?.id, context: 'counter', brand: previewData.brand }), [brand?.id, previewData])
  const isTattoo = isStorefront && brand?.industry === TATTOO_INDUSTRY

  return (
    <div>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 32 }}>
        <div>
          <h1 style={{ fontSize: '1.8rem', fontWeight: 700 }}>Brand</h1>
          <p style={{ color: 'var(--text-muted)', fontSize: '0.9rem', marginTop: 4 }}>
            Identity, colors, kit, and links. Changes preview live on the right.
          </p>
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
          {saved && <span style={{ color: 'var(--success)', fontWeight: 600, fontSize: '0.9rem' }}>Saved!</span>}
          <button onClick={() => setShowPreviewModal(true)} className="btn btn-secondary">
            Preview
          </button>
          <button onClick={handleSave} className="btn btn-primary" disabled={saving}>
            {saving ? 'Saving...' : 'Save Changes'}
          </button>
        </div>
      </div>

      <div className="brand-layout" style={{ display: 'grid', gridTemplateColumns: '1fr 390px', gap: 32, alignItems: 'start' }}>

        {/* LEFT COLUMN - FORM */}
        <form onSubmit={handleSave} style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>

          {/* Identity */}
          <div className="card" style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
            <label style={{ fontSize: '0.9rem', fontWeight: 600 }}>Identity</label>
            <input className="input" placeholder="Brand Name" value={form.name}
              onChange={e => setForm({ ...form, name: e.target.value })} required />

            {/* Logo */}
            <div>
              <label style={{ fontSize: '0.8rem', color: 'var(--text-muted)', marginBottom: 6, display: 'block' }}>
                Logo
              </label>
              <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
                {currentLogo ? (
                  <img src={currentLogo} alt="Logo" style={{
                    width: 56, height: 56, borderRadius: 8, objectFit: 'contain',
                    background: 'var(--bg)', padding: 4, border: '1px solid var(--border)',
                  }} />
                ) : (
                  <div style={{
                    width: 56, height: 56, borderRadius: 8, background: 'var(--bg)',
                    border: '1px solid var(--border)', display: 'flex', alignItems: 'center',
                    justifyContent: 'center', color: 'var(--text-muted)', fontSize: '0.7rem',
                  }}>None</div>
                )}
                <label className="btn btn-secondary" style={{ cursor: 'pointer', fontSize: '0.8rem', padding: '8px 14px' }}>
                  {logoUploading ? 'Uploading...' : currentLogo ? 'Replace' : 'Upload'}
                  <input type="file" accept="image/*" style={{ display: 'none' }}
                    onChange={e => e.target.files[0] && uploadLogo(e.target.files[0])} />
                </label>
                {currentLogo && (
                  <button type="button" onClick={() => setForm({ ...form, logo_url: '', logo_dark_url: '' })}
                    style={{ background: 'none', border: 'none', color: 'var(--danger)', cursor: 'pointer', fontSize: '0.8rem' }}>
                    Remove
                  </button>
                )}
              </div>
              <p style={{ color: 'var(--text-muted)', fontSize: '0.78rem', margin: '8px 0 0' }}>
                A PNG with a transparent background looks best on your scan page.
              </p>
            </div>

            {/* Logo alignment */}
            <div>
              <label style={{ fontSize: '0.8rem', color: 'var(--text-muted)', marginBottom: 6, display: 'block' }}>
                Logo Alignment
              </label>
              <div style={{ display: 'flex', gap: 6 }}>
                {['left', 'center', 'right'].map(a => (
                  <button key={a} type="button" onClick={() => setForm({ ...form, logo_align: a })}
                    style={{
                      flex: 1, padding: '8px 0', borderRadius: 6, cursor: 'pointer',
                      fontSize: '0.8rem', fontWeight: 600, textTransform: 'capitalize',
                      border: form.logo_align === a ? '2px solid #FAFAFA' : '1px solid var(--border)',
                      background: form.logo_align === a ? 'rgba(255,255,255,0.06)' : 'var(--bg)',
                      color: form.logo_align === a ? '#FAFAFA' : 'var(--text-muted)',
                    }}>
                    {a}
                  </button>
                ))}
              </div>
            </div>

            {/* Logo size */}
            <div>
              <label style={{ fontSize: '0.8rem', color: 'var(--text-muted)', marginBottom: 6, display: 'block' }}>
                Logo Size
              </label>
              <input type="range" min={20} max={100} value={form.logo_size || 70}
                onChange={e => setForm({ ...form, logo_size: parseInt(e.target.value) })}
                style={{ width: '100%', accentColor: '#FAFAFA' }} />
            </div>
          </div>

          {/* Buttons */}
          <div className="card" style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
            <label style={{ fontSize: '0.9rem', fontWeight: 600 }}>Buttons</label>

            <div>
              <label style={{ fontSize: '0.8rem', color: 'var(--text-muted)', marginBottom: 6, display: 'block' }}>
                Button Color
              </label>
              <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
                <input type="color" value={form.accent_hex} onChange={e => handleAccentChange(e.target.value)}
                  style={{ width: 44, height: 44, border: '1px solid var(--border)', borderRadius: 8, padding: 2, cursor: 'pointer', background: 'transparent' }} />
                <input className="input" value={form.accent_hex}
                  onChange={e => {
                    const v = e.target.value
                    if (/^#[0-9A-Fa-f]{0,6}$/.test(v)) {
                      setForm(f => ({ ...f, accent_hex: v }))
                      if (/^#[0-9A-Fa-f]{6}$/.test(v)) handleAccentChange(v)
                    }
                  }}
                  style={{ width: 120, fontFamily: 'monospace' }} />
              </div>
            </div>

            <div>
              <label style={{ fontSize: '0.8rem', color: 'var(--text-muted)', marginBottom: 6, display: 'block' }}>
                Button Text Color (auto-computed for contrast)
              </label>
              <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
                <div style={{
                  width: 44, height: 44, borderRadius: 8, background: form.accent_hex,
                  display: 'flex', alignItems: 'center', justifyContent: 'center',
                  border: '1px solid var(--border)', fontWeight: 700, fontSize: '0.7rem',
                  color: form.accent_ink_hex,
                }}>Aa</div>
                <span style={{ fontFamily: 'monospace', fontSize: '0.85rem', color: 'var(--text-muted)' }}>
                  {form.accent_ink_hex}
                </span>
              </div>
            </div>
          </div>

          {/* Kit */}
          <div className="card" style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
            <label style={{ fontSize: '0.9rem', fontWeight: 600 }}>Kit</label>
            <p style={{ color: 'var(--text-muted)', fontSize: '0.8rem', marginTop: -8 }}>
              The look of your scan page: background, tiles, corners and heading font.
            </p>
            <link href={KIT_FONTS_URL} rel="stylesheet" />
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(170px, 1fr))', gap: 10 }}>
              {KITS.filter(k => (!k.storefrontOnly || isStorefront) && (!k.tattoo || isTattoo)).sort((a, b) => (b.tattoo ? 1 : 0) - (a.tattoo ? 1 : 0)).map(k => {
                const look = getKit(k.id, form)
                const selected = form.kit === k.id
                const accent = form.accent_hex || '#FAFAFA'
                return (
                  <button type="button" key={k.id} onClick={() => setForm({ ...form, kit: k.id })} style={{
                    padding: 0, borderRadius: 12, cursor: 'pointer', overflow: 'hidden', textAlign: 'left', font: 'inherit',
                    border: selected ? '2px solid #FAFAFA' : '1px solid var(--border)', background: 'var(--bg)',
                  }}>
                    <div style={{ background: look.bg, ...(look.pattern ? { backgroundImage: look.pattern, backgroundSize: look.patternSize } : {}), padding: 10, display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 6 }}>
                      {[0, 1].map(i => (
                        <div key={i} style={{
                          background: look.card, border: `${look.borderW || 1}px solid ${look.border}`, borderRadius: Math.round(look.radius / 2),
                          padding: 8, height: 58, display: 'flex', flexDirection: 'column', justifyContent: 'space-between',
                        }}>
                          <div style={{ width: 14, height: 14, borderRadius: Math.max(3, Math.round(look.radius / 4)), background: accent, opacity: 0.9 }} />
                          <div style={{
                            fontFamily: `'${look.font}', Inter, sans-serif`, fontWeight: look.weight, textTransform: look.transform,
                            letterSpacing: look.tracking, color: look.text, fontSize: 13 * (look.fontScale || 1), lineHeight: 1, whiteSpace: 'nowrap',
                          }}>{i === 0 ? 'Menu' : 'Hours'}</div>
                        </div>
                      ))}
                    </div>
                    <div style={{ padding: '9px 12px' }}>
                      <div style={{ fontSize: '0.85rem', fontWeight: 600, color: 'var(--text)' }}>{k.name}</div>
                      <div style={{ fontSize: '0.72rem', color: 'var(--text-muted)' }}>{k.desc}</div>
                    </div>
                  </button>
                )
              })}
            </div>

            {isTattoo && (
              <div style={{ marginTop: 6 }}>
                <div style={{ fontSize: '0.85rem', fontWeight: 600, marginBottom: 10 }}>Lettering</div>
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(130px, 1fr))', gap: 8 }}>
                  {[{ id: null, name: 'Matches kit' }, ...LETTERING].map(l => {
                    const face = l.id ? l : KITS.find(k => k.id === form.kit) || KITS[0]
                    const on = (form.kit_font || null) === l.id
                    return (
                      <button type="button" key={l.name} aria-pressed={on} onClick={() => setForm({ ...form, kit_font: l.id })} style={{
                        padding: '12px 10px 9px', borderRadius: 10, cursor: 'pointer', textAlign: 'center', background: 'var(--bg)', color: 'var(--text)',
                        border: on ? '2px solid #FAFAFA' : '1px solid var(--border)', font: 'inherit', minWidth: 0,
                      }}>
                        <span style={{ display: 'block', height: 28, lineHeight: '28px', overflow: 'hidden', whiteSpace: 'nowrap', fontFamily: `'${face.id && l.id ? face.id : face.font}', Inter, sans-serif`, fontWeight: face.weight, fontSize: 19 * (face.fontScale || 1) }}>Tattoo</span>
                        <span style={{ display: 'block', fontSize: '0.72rem', color: 'var(--text-muted)', marginTop: 4 }}>{l.name}</span>
                      </button>
                    )
                  })}
                </div>
              </div>
            )}

            {/* Custom kit color pickers */}
            {form.kit === 'custom' && (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 12, marginTop: 4 }}>
                {[
                  { key: 'kit_bg', label: 'Background' },
                  { key: 'kit_card', label: 'Card / Tile' },
                  { key: 'kit_border', label: 'Border' },
                ].map(({ key, label }) => (
                  <div key={key} style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                    <label style={{ fontSize: '0.8rem', color: 'var(--text-muted)', width: 80 }}>{label}</label>
                    <input type="color" value={form[key]} onChange={e => setForm({ ...form, [key]: e.target.value })}
                      style={{ width: 36, height: 30, border: 'none', borderRadius: 6, cursor: 'pointer', background: 'none', padding: 0 }} />
                    <input className="input" value={form[key]}
                      onChange={e => setForm({ ...form, [key]: e.target.value })}
                      style={{ width: 100, fontFamily: 'monospace', fontSize: '0.85rem' }} />
                  </div>
                ))}

                {/* Background image */}
                <div style={{ marginTop: 4 }}>
                  <label style={{ display: 'block', fontSize: '0.8rem', color: 'var(--text-muted)', marginBottom: 6 }}>Background Image</label>
                  {form.kit_bg_image ? (
                    <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                      <div style={{
                        width: 60, height: 60, borderRadius: 8, backgroundImage: `url(${form.kit_bg_image})`,
                        backgroundSize: 'cover', backgroundPosition: 'center', border: '1px solid var(--border)',
                      }} />
                      <label className="btn btn-secondary" style={{ cursor: 'pointer', fontSize: '0.8rem', padding: '6px 12px' }}>
                        Replace
                        <input type="file" accept="image/*" style={{ display: 'none' }} onChange={async e => {
                          const file = e.target.files[0]
                          if (!file || !supabase || !brand?.id) return
                          const ext = file.name.split('.').pop()
                          const fileName = `${brand.id}/kit-bg-${Date.now()}.${ext}`
                          const { error } = await supabase.storage.from('product-images').upload(fileName, file)
                          if (error) { alert('Upload failed'); return }
                          const { data } = supabase.storage.from('product-images').getPublicUrl(fileName)
                          setForm({ ...form, kit_bg_image: data.publicUrl })
                        }} />
                      </label>
                      <button onClick={() => setForm({ ...form, kit_bg_image: '' })} style={{
                        background: 'none', border: 'none', color: 'var(--danger)', fontSize: '0.8rem', cursor: 'pointer',
                      }}>Remove</button>
                    </div>
                  ) : (
                    <label className="btn btn-secondary" style={{ cursor: 'pointer', fontSize: '0.8rem', padding: '8px 14px', display: 'inline-block' }}>
                      Upload Image
                      <input type="file" accept="image/*" style={{ display: 'none' }} onChange={async e => {
                        const file = e.target.files[0]
                        if (!file || !supabase || !brand?.id) return
                        const ext = file.name.split('.').pop()
                        const fileName = `${brand.id}/kit-bg-${Date.now()}.${ext}`
                        const { error } = await supabase.storage.from('product-images').upload(fileName, file)
                        if (error) { alert('Upload failed'); return }
                        const { data } = supabase.storage.from('product-images').getPublicUrl(fileName)
                        setForm({ ...form, kit_bg_image: data.publicUrl })
                      }} />
                    </label>
                  )}
                  <p style={{ fontSize: '0.7rem', color: 'var(--text-muted)', marginTop: 4 }}>
                    Optional. Covers the full page behind cards and tiles.
                  </p>
                </div>
              </div>
            )}
          </div>

          {/* Links */}
          <div className="card" style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
            <label style={{ fontSize: '0.9rem', fontWeight: 600 }}>Socials</label>
            <p style={{ color: 'var(--text-muted)', fontSize: '0.8rem', marginTop: -8 }}>
              These appear on all your scan pages.
            </p>
            {LINK_FIELDS.map(f => (
              <div key={f.key} style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                <span style={{ width: 22, height: 22, flexShrink: 0, color: 'var(--text-muted)' }}
                  dangerouslySetInnerHTML={{ __html: f.svg }} />
                <input className="input" placeholder={f.placeholder} value={form[f.key] || ''}
                  onChange={e => setForm({ ...form, [f.key]: e.target.value })}
                  style={{ flex: 1, padding: '8px 12px', fontSize: '0.85rem' }} />
              </div>
            ))}
          </div>
        </form>

        {/* RIGHT COLUMN - PREVIEW */}
        <div className="brand-preview-col" style={{ position: 'sticky', top: 32 }}>
          {/* Preview controls */}
          <div style={{ display: isStorefront ? 'none' : 'flex', gap: 10, marginBottom: 12 }}>
            <select className="input" value={previewProductId}
              onChange={e => setPreviewProductId(e.target.value)}
              style={{ flex: 1, padding: '8px 10px', fontSize: '0.8rem' }}>
              <option value="">No product</option>
              {products.map(p => (
                <option key={p.id} value={p.id}>{p.name}</option>
              ))}
            </select>
          </div>

          {/* Phone frame */}
          <div style={{
            width: 390, borderRadius: 32, border: '3px solid #3F3F46',
            overflow: 'hidden', background: '#09090B',
            height: 700, overflowY: 'auto',
          }}>
            {isStorefront ? <StorefrontScanPage preview={storefrontPreview} /> : <ScanPage previewData={previewData} />}
          </div>
        </div>

      </div>

      {/* Preview Modal */}
      {showPreviewModal && (
        <div onClick={() => setShowPreviewModal(false)} style={{
          position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.7)',
          display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 50,
        }}>
          <div onClick={e => e.stopPropagation()} style={{
            width: 390, borderRadius: 32, border: '3px solid #3F3F46',
            overflow: 'hidden', background: '#09090B',
            height: '85vh', overflowY: 'auto',
          }}>
            {isStorefront ? <StorefrontScanPage preview={storefrontPreview} /> : <ScanPage previewData={previewData} />}
          </div>
        </div>
      )}
    </div>
  )
}
