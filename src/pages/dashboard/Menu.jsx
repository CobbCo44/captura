import { useState, useEffect, useRef } from 'react'
import { supabase } from '../../lib/supabase'
import { isBilledPerLocation } from '../../lib/billingAccess'

function parseCSV(text) {
  const lines = text.split(/\r?\n/).filter(l => l.trim())
  if (lines.length < 2) return []
  const headers = lines[0].split(',').map(h => h.trim().toLowerCase().replace(/['"]/g, ''))
  const nameIdx = headers.findIndex(h => /^name$/i.test(h))
  const descIdx = headers.findIndex(h => /desc/i.test(h))
  const priceIdx = headers.findIndex(h => /price/i.test(h))
  const catIdx = headers.findIndex(h => /cat/i.test(h) || /type/i.test(h) || /group/i.test(h))
  if (nameIdx === -1) return []
  return lines.slice(1).map(line => {
    const cols = line.match(/(".*?"|[^",]+|(?<=,)(?=,))/g)?.map(c => c.replace(/^"|"$/g, '').trim()) || line.split(',').map(c => c.trim())
    return {
      name: cols[nameIdx] || '',
      description: descIdx >= 0 ? cols[descIdx] || '' : '',
      price: priceIdx >= 0 ? parseFloat((cols[priceIdx] || '').replace(/[^0-9.]/g, '')) || null : null,
      category: catIdx >= 0 ? cols[catIdx] || 'General' : 'General',
    }
  }).filter(r => r.name)
}

export default function Menu({ brand }) {
  const [items, setItems] = useState([])
  const [loading, setLoading] = useState(true)
  const [showModal, setShowModal] = useState(false)
  const [editingItem, setEditingItem] = useState(null)
  const [saving, setSaving] = useState(false)
  const [filterCategory, setFilterCategory] = useState('all')
  const [form, setForm] = useState({
    name: '', description: '', price: '', category: '', image_url: '', active: true,
  })
  const [imageFile, setImageFile] = useState(null)
  const [imagePreview, setImagePreview] = useState(null)

  // Menu images (multiple)
  const [menuImages, setMenuImages] = useState([])
  const [uploadingMenuImage, setUploadingMenuImage] = useState(false)
  const [dragging, setDragging] = useState(false)
  const dropRef = useRef(null)
  const [editingLabel, setEditingLabel] = useState(null)
  const [labelValue, setLabelValue] = useState('')

  // CSV import
  const [csvPreview, setCsvPreview] = useState(null)
  const [importingCSV, setImportingCSV] = useState(false)

  // Store info state
  const [storeForm, setStoreForm] = useState({
    store_address: '', store_phone: '', store_email: '', store_video_url: '',
  })
  const [hours, setHours] = useState([])
  const [hoursLocationId, setHoursLocationId] = useState(null) // null = default/brand-wide
  const [storeSaving, setStoreSaving] = useState(false)
  const [storeSaved, setStoreSaved] = useState(false)

  // Locations state
  const [locations, setLocations] = useState([])
  const [showLocationForm, setShowLocationForm] = useState(false)
  const [editingLocation, setEditingLocation] = useState(null)
  const [locationForm, setLocationForm] = useState({ name: '', address: '', phone: '' })
  const [locationSaving, setLocationSaving] = useState(false)
  const [locationQuote, setLocationQuote] = useState(null) // { action, loc?, quote } awaiting the owner's OK
  const [locationError, setLocationError] = useState('')

  const dayNames = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday']

  useEffect(() => {
    loadItems()
    loadStoreInfo()
    loadHours()
    loadLocations()
  }, [brand])

  async function loadItems() {
    if (!supabase || !brand?.id || brand.id === 'demo') {
      setItems([])
      setLoading(false)
      return
    }
    const { data } = await supabase
      .from('menu_items')
      .select('*')
      .eq('brand_id', brand.id)
      .order('category')
      .order('sort_order')
      .order('name')
    setItems(data || [])
    setLoading(false)
  }

  async function loadStoreInfo() {
    if (!brand) return
    setStoreForm({
      store_address: brand.store_address || '',
      store_phone: brand.store_phone || '',
      store_email: brand.store_email || '',
      store_video_url: brand.store_video_url || '',
    })
    await loadMenuImages()
  }

  async function loadMenuImages() {
    if (!supabase || !brand?.id || brand.id === 'demo') return
    const { data } = await supabase
      .from('menu_images')
      .select('*')
      .eq('brand_id', brand.id)
      .order('sort_order')
      .order('created_at')
    setMenuImages(data || [])
  }

  async function loadHours(locationId = null) {
    if (!supabase || !brand?.id || brand.id === 'demo') return
    let query = supabase
      .from('store_hours')
      .select('*')
      .eq('brand_id', brand.id)
      .order('day_of_week')
    if (locationId) {
      query = query.eq('location_id', locationId)
    } else {
      query = query.is('location_id', null)
    }
    const { data } = await query
    if (data && data.length > 0) {
      setHours(data)
    } else {
      // Initialize default hours
      setHours(dayNames.map((_, i) => ({
        day_of_week: i,
        open_time: '09:00',
        close_time: '17:00',
        closed: i === 0, // Sunday closed by default
      })))
    }
    setHoursLocationId(locationId)
  }

  async function loadLocations() {
    if (!supabase || !brand?.id || brand.id === 'demo') return
    const { data } = await supabase
      .from('store_locations')
      .select('*')
      .eq('brand_id', brand.id)
      .order('sort_order')
      .order('name')
    setLocations(data || [])
  }

  // --- Menu image/PDF upload (multiple) ---
  async function handleMenuImageUpload(file) {
    if (!supabase || !brand?.id || brand.id === 'demo') return
    const allowed = ['image/jpeg', 'image/png', 'image/webp', 'application/pdf']
    if (!allowed.includes(file.type)) {
      alert('Please upload a JPG, PNG, WebP image, or a PDF.')
      return
    }
    setUploadingMenuImage(true)
    const ext = file.name.split('.').pop()
    const fileName = `${brand.id}/menu-image-${Date.now()}-${Math.random().toString(36).slice(2, 6)}.${ext}`
    const { error } = await supabase.storage.from('product-images').upload(fileName, file)
    if (error) {
      alert('Upload failed: ' + error.message)
      setUploadingMenuImage(false)
      return
    }
    const { data: urlData } = supabase.storage.from('product-images').getPublicUrl(fileName)
    const url = urlData.publicUrl
    const nextSort = menuImages.length
    const label = file.name.replace(/\.[^.]+$/, '').replace(/[-_]/g, ' ').replace(/\b\w/g, c => c.toUpperCase()) || 'Menu'
    await supabase.from('menu_images').insert({
      brand_id: brand.id, url, label, sort_order: nextSort,
    })
    await loadMenuImages()
    setUploadingMenuImage(false)
  }

  async function handleMultipleFiles(files) {
    for (const file of files) {
      await handleMenuImageUpload(file)
    }
  }

  async function removeMenuImage(id) {
    if (!supabase || !brand?.id) return
    await supabase.from('menu_images').delete().eq('id', id)
    setMenuImages(menuImages.filter(m => m.id !== id))
  }

  async function updateMenuLabel(id, label) {
    if (!supabase) return
    await supabase.from('menu_images').update({ label }).eq('id', id)
    setMenuImages(menuImages.map(m => m.id === id ? { ...m, label } : m))
    setEditingLabel(null)
  }

  async function moveMenu(id, direction) {
    const idx = menuImages.findIndex(m => m.id === id)
    const swapIdx = idx + direction
    if (swapIdx < 0 || swapIdx >= menuImages.length) return
    const updated = [...menuImages]
    ;[updated[idx], updated[swapIdx]] = [updated[swapIdx], updated[idx]]
    setMenuImages(updated)
    await Promise.all(updated.map((m, i) =>
      supabase.from('menu_images').update({ sort_order: i }).eq('id', m.id)
    ))
  }

  const handleDrop = (e) => {
    e.preventDefault()
    setDragging(false)
    const files = Array.from(e.dataTransfer.files)
    if (files.length === 1) {
      handleMenuImageUpload(files[0])
    } else if (files.length > 1) {
      handleMultipleFiles(files)
    }
  }

  // --- CSV import ---
  function handleCSVSelect(e) {
    const file = e.target.files[0]
    if (!file) return
    const reader = new FileReader()
    reader.onload = (ev) => {
      const parsed = parseCSV(ev.target.result)
      if (parsed.length === 0) {
        alert('Could not parse CSV. Make sure it has a "Name" column header.')
        return
      }
      setCsvPreview(parsed)
    }
    reader.readAsText(file)
  }

  async function importCSVItems() {
    if (!supabase || !brand?.id || !csvPreview?.length) return
    setImportingCSV(true)
    const rows = csvPreview.map((r, i) => ({
      brand_id: brand.id,
      name: r.name,
      description: r.description || null,
      price: r.price || null,
      category: r.category || 'General',
      active: true,
      sort_order: i,
    }))
    const { error } = await supabase.from('menu_items').insert(rows)
    if (error) {
      alert('Import error: ' + error.message)
    } else {
      setCsvPreview(null)
      await loadItems()
    }
    setImportingCSV(false)
  }

  // Paying storefronts are billed per location, so adding or removing one goes
  // through the server, and only at a total the owner has agreed to.
  const callLocation = async (body) => {
    try {
      const { data: { session } } = await supabase.auth.getSession()
      const res = await fetch('/.netlify/functions/store-location', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${session?.access_token || ''}` },
        body: JSON.stringify({ brand_id: brand.id, ...body }),
      })
      return await res.json()
    } catch {
      return { error: 'Could not reach billing. Check your connection and try again.' }
    }
  }

  const changeBilledLocation = async (action, loc, confirmedQuote = null) => {
    setLocationSaving(true)
    setLocationError('')
    let quote = confirmedQuote
    if (!quote) {
      quote = await callLocation({ action: `quote_${action}` })
      // Ask first whenever the bill changes
      if (!quote.error && quote.total !== quote.current_total) {
        setLocationQuote({ action, loc, quote })
        setLocationSaving(false)
        return
      }
    }
    const result = quote.error ? quote : await callLocation({
      action, confirmed_total: quote.total,
      ...(action === 'add' ? { location: locationForm } : { location_id: loc.id }),
    })
    setLocationSaving(false)
    if (result.needs_confirm) { setLocationQuote({ action, loc, quote: result }); return }
    setLocationQuote(null)
    if (result.error) { setLocationError(result.error); return }
    if (action === 'add') {
      setLocations([...locations, result.location])
      setShowLocationForm(false)
    } else {
      setLocations(locations.filter(l => l.id !== loc.id))
    }
  }

  const openLocationCreate = () => {
    setLocationError('')
    setEditingLocation(null)
    setLocationForm({ name: '', address: '', phone: '' })
    setShowLocationForm(true)
  }

  const openLocationEdit = (loc) => {
    setEditingLocation(loc)
    setLocationForm({ name: loc.name, address: loc.address || '', phone: loc.phone || '' })
    setShowLocationForm(true)
  }

  const handleLocationSubmit = async (e) => {
    e.preventDefault()
    if (!supabase || !brand?.id || !locationForm.name.trim()) return
    if (!editingLocation && isBilledPerLocation(brand)) { changeBilledLocation('add'); return }
    setLocationSaving(true)

    const payload = {
      name: locationForm.name.trim(),
      address: locationForm.address || null,
      phone: locationForm.phone || null,
    }

    if (editingLocation) {
      const { data, error } = await supabase
        .from('store_locations').update(payload).eq('id', editingLocation.id).select().single()
      if (error) alert(`Error: ${error.message}`)
      else setLocations(locations.map(l => l.id === data.id ? data : l))
    } else {
      const { data, error } = await supabase
        .from('store_locations').insert({ ...payload, brand_id: brand.id }).select().single()
      if (error) alert(`Error: ${error.message}`)
      else setLocations([...locations, data])
    }

    setLocationSaving(false)
    setShowLocationForm(false)
    setEditingLocation(null)
  }

  const handleLocationDelete = async (loc) => {
    // With only one location left the bill doesn't change, so the usual prompt applies
    if (isBilledPerLocation(brand)) {
      if (locations.length > 1 || confirm(`Delete "${loc.name}"?`)) changeBilledLocation('remove', loc)
      return
    }
    if (!confirm(`Delete "${loc.name}"?`)) return
    const { error } = await supabase.from('store_locations').delete().eq('id', loc.id)
    if (error) alert(`Error: ${error.message}`)
    else setLocations(locations.filter(l => l.id !== loc.id))
  }

  const categories = [...new Set(items.map(i => i.category))].sort()

  const openCreate = () => {
    setEditingItem(null)
    setForm({ name: '', description: '', price: '', category: categories[0] || '', active: true, image_url: '' })
    setImageFile(null)
    setImagePreview(null)
    setShowModal(true)
  }

  const openEdit = (item) => {
    setEditingItem(item)
    setForm({
      name: item.name,
      description: item.description || '',
      price: item.price || '',
      category: item.category || '',
      active: item.active !== false,
      image_url: item.image_url || '',
    })
    setImageFile(null)
    setImagePreview(item.image_url || null)
    setShowModal(true)
  }

  const handleImageSelect = (e) => {
    const file = e.target.files[0]
    if (!file) return
    setImageFile(file)
    const reader = new FileReader()
    reader.onload = (ev) => setImagePreview(ev.target.result)
    reader.readAsDataURL(file)
  }

  const handleSubmit = async (e) => {
    e.preventDefault()
    if (!supabase || !brand?.id) return
    setSaving(true)

    let imageUrl = form.image_url
    if (imageFile) {
      const fileExt = imageFile.name.split('.').pop()
      const fileName = `${brand.id}/menu-${Date.now()}.${fileExt}`
      const { error } = await supabase.storage.from('product-images').upload(fileName, imageFile)
      if (!error) {
        const { data } = supabase.storage.from('product-images').getPublicUrl(fileName)
        imageUrl = data.publicUrl
      }
    }

    const payload = {
      name: form.name,
      description: form.description || null,
      price: form.price ? parseFloat(form.price) : null,
      category: form.category || 'General',
      active: form.active,
      image_url: imageUrl || null,
    }

    if (editingItem) {
      const { data, error } = await supabase
        .from('menu_items')
        .update(payload)
        .eq('id', editingItem.id)
        .select().single()
      if (error) alert(`Error: ${error.message}`)
      else setItems(items.map(i => i.id === data.id ? data : i))
    } else {
      const maxSort = items.filter(i => i.category === payload.category).reduce((max, i) => Math.max(max, i.sort_order || 0), 0)
      const { data, error } = await supabase
        .from('menu_items')
        .insert({ ...payload, brand_id: brand.id, sort_order: maxSort + 1 })
        .select().single()
      if (error) alert(`Error: ${error.message}`)
      else setItems([...items, data])
    }

    setSaving(false)
    setShowModal(false)
    setEditingItem(null)
  }

  const handleDelete = async (item) => {
    if (!confirm(`Delete "${item.name}"?`)) return
    const { error } = await supabase.from('menu_items').delete().eq('id', item.id)
    if (error) alert(`Error: ${error.message}`)
    else setItems(items.filter(i => i.id !== item.id))
  }

  const toggleActive = async (item) => {
    const { data } = await supabase
      .from('menu_items')
      .update({ active: !item.active })
      .eq('id', item.id)
      .select().single()
    if (data) setItems(items.map(i => i.id === data.id ? data : i))
  }

  const handleSaveStore = async (e) => {
    e.preventDefault()
    if (!supabase || !brand?.id) return
    setStoreSaving(true)

    const { error } = await supabase.from('brands')
      .update({
        store_address: storeForm.store_address || null,
        store_phone: storeForm.store_phone || null,
        store_email: storeForm.store_email || null,
        store_video_url: storeForm.store_video_url || null,
      })
      .eq('id', brand.id)

    // Save hours — delete + insert to avoid expression-index upsert issues
    const deleteQuery = supabase
      .from('store_hours')
      .delete()
      .eq('brand_id', brand.id)
    if (hoursLocationId) {
      await deleteQuery.eq('location_id', hoursLocationId)
    } else {
      await deleteQuery.is('location_id', null)
    }
    const hoursRows = hours.map(h => ({
      brand_id: brand.id,
      location_id: hoursLocationId || null,
      day_of_week: h.day_of_week,
      open_time: h.closed ? null : h.open_time,
      close_time: h.closed ? null : h.close_time,
      closed: h.closed,
    }))
    await supabase.from('store_hours').insert(hoursRows)

    if (!error) {
      setStoreSaved(true)
      setTimeout(() => setStoreSaved(false), 2000)
    } else {
      alert(`Error: ${error.message}`)
    }
    setStoreSaving(false)
  }

  const updateHour = (dayIndex, field, value) => {
    setHours(hours.map(h =>
      h.day_of_week === dayIndex ? { ...h, [field]: value } : h
    ))
  }

  const filteredItems = filterCategory === 'all' ? items : items.filter(i => i.category === filterCategory)

  const [tab, setTab] = useState('items')

  return (
    <div>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 24 }}>
        <div>
          <h1 style={{ fontSize: '1.8rem', fontWeight: 700 }}>Menu / Services</h1>
          <p style={{ color: 'var(--text-muted)', fontSize: '0.9rem', marginTop: 4 }}>
            Manage what customers see when they scan your QR code
          </p>
        </div>
        {tab === 'items' && (
          <button className="btn btn-primary" onClick={openCreate}>+ Add Item</button>
        )}
      </div>

      {/* Tabs */}
      <div style={{ display: 'flex', gap: 0, marginBottom: 28, borderBottom: '1px solid var(--border)' }}>
        {[
          { key: 'items', label: `Items${items.length ? ` (${items.length})` : ''}` },
          { key: 'store', label: 'Store Info' },
        ].map(t => (
          <button key={t.key} onClick={() => setTab(t.key)} style={{
            padding: '10px 20px', fontSize: '0.85rem', fontWeight: 600, cursor: 'pointer',
            background: 'none', border: 'none', borderBottom: tab === t.key ? '2px solid white' : '2px solid transparent',
            color: tab === t.key ? 'var(--text)' : 'var(--text-muted)',
            transition: 'all 0.2s',
          }}>{t.label}</button>
        ))}
      </div>

      {/* Items Tab */}
      {tab === 'items' && <>
        {/* Menu Image Upload + CSV Import */}
        <div className="card" style={{ marginBottom: 24 }}>
          {/* Uploaded menu images */}
          {menuImages.length > 0 && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 10, marginBottom: 12 }}>
              {menuImages.map((mi, idx) => (
                <div key={mi.id} style={{
                  display: 'flex', alignItems: 'center', gap: 12,
                  padding: 12, borderRadius: 10,
                  background: 'rgba(255,255,255,0.03)', border: '1px solid var(--border)',
                }}>
                  {/* Thumbnail / icon */}
                  {mi.url.endsWith('.pdf') ? (
                    <div style={{
                      width: 56, height: 56, borderRadius: 8, background: 'rgba(255,255,255,0.06)',
                      display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: '1.4rem', flexShrink: 0,
                    }}>📄</div>
                  ) : (
                    <img src={mi.url} alt={mi.label} style={{
                      width: 56, height: 56, borderRadius: 8, objectFit: 'cover', flexShrink: 0,
                    }} />
                  )}

                  {/* Label (editable) */}
                  <div style={{ flex: 1, minWidth: 0 }}>
                    {editingLabel === mi.id ? (
                      <form onSubmit={e => { e.preventDefault(); updateMenuLabel(mi.id, labelValue) }}
                        style={{ display: 'flex', gap: 6 }}>
                        <input className="input" value={labelValue}
                          onChange={e => setLabelValue(e.target.value)}
                          autoFocus style={{ fontSize: '0.85rem', padding: '4px 8px' }} />
                        <button type="submit" className="btn btn-primary" style={{ fontSize: '0.75rem', padding: '4px 10px' }}>Save</button>
                        <button type="button" onClick={() => setEditingLabel(null)} style={{
                          background: 'none', border: 'none', color: 'var(--text-muted)', fontSize: '0.75rem', cursor: 'pointer',
                        }}>Cancel</button>
                      </form>
                    ) : (
                      <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                        <span style={{ fontWeight: 600, fontSize: '0.9rem' }}>{mi.label}</span>
                        <button onClick={() => { setEditingLabel(mi.id); setLabelValue(mi.label) }} style={{
                          background: 'none', border: 'none', color: 'var(--text-muted)', fontSize: '0.7rem', cursor: 'pointer',
                        }}>rename</button>
                      </div>
                    )}
                    <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)', marginTop: 2 }}>
                      {mi.url.endsWith('.pdf') ? 'PDF' : 'Image'}
                    </div>
                  </div>

                  {/* Reorder + delete */}
                  <div style={{ display: 'flex', gap: 4, flexShrink: 0, alignItems: 'center' }}>
                    {menuImages.length > 1 && (
                      <>
                        <button onClick={() => moveMenu(mi.id, -1)} disabled={idx === 0} style={{
                          background: 'none', border: 'none', color: idx === 0 ? 'var(--border)' : 'var(--text-muted)',
                          fontSize: '1rem', cursor: idx === 0 ? 'default' : 'pointer', padding: '2px 4px',
                        }}>▲</button>
                        <button onClick={() => moveMenu(mi.id, 1)} disabled={idx === menuImages.length - 1} style={{
                          background: 'none', border: 'none', color: idx === menuImages.length - 1 ? 'var(--border)' : 'var(--text-muted)',
                          fontSize: '1rem', cursor: idx === menuImages.length - 1 ? 'default' : 'pointer', padding: '2px 4px',
                        }}>▼</button>
                      </>
                    )}
                    <button onClick={() => removeMenuImage(mi.id)} style={{
                      background: 'none', border: 'none', color: 'var(--danger)', fontSize: '0.8rem', cursor: 'pointer', padding: '4px 8px',
                    }}>Remove</button>
                  </div>
                </div>
              ))}
            </div>
          )}

          {/* Drag-and-drop zone (always visible for adding more) */}
          <div
            ref={dropRef}
            onDragOver={e => { e.preventDefault(); setDragging(true) }}
            onDragLeave={() => setDragging(false)}
            onDrop={handleDrop}
            style={{
              border: `2px dashed ${dragging ? '#FAFAFA' : 'var(--border)'}`,
              borderRadius: 12,
              padding: '24px 20px',
              textAlign: 'center',
              cursor: 'pointer',
              transition: 'border-color 0.2s, background 0.2s',
              background: dragging ? 'rgba(255,255,255,0.04)' : 'transparent',
              marginBottom: 12,
            }}
            onClick={() => document.getElementById('menu-image-input').click()}
          >
            {uploadingMenuImage ? (
              <div style={{ color: 'var(--text-muted)', fontSize: '0.85rem' }}>Uploading...</div>
            ) : (
              <>
                <div style={{ fontSize: '1.5rem', marginBottom: 8 }}>{menuImages.length > 0 ? '➕' : '📋'}</div>
                <div style={{ fontSize: '0.9rem', fontWeight: 600, marginBottom: 4 }}>
                  {menuImages.length > 0 ? 'Add another menu' : 'Drop your menu images or PDFs here'}
                </div>
                <div style={{ fontSize: '0.8rem', color: 'var(--text-muted)' }}>
                  JPG, PNG, WebP, or PDF. {menuImages.length === 0 ? 'You can upload multiple menus.' : 'Drop one or more files.'}
                </div>
              </>
            )}
            <input id="menu-image-input" type="file" accept="image/*,.pdf" multiple style={{ display: 'none' }}
              onChange={e => {
                const files = Array.from(e.target.files)
                if (files.length === 1) handleMenuImageUpload(files[0])
                else if (files.length > 1) handleMultipleFiles(files)
                e.target.value = ''
              }} />
          </div>

          {/* CSV Import */}
          <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
            <label className="btn btn-secondary" style={{ cursor: 'pointer', fontSize: '0.8rem', padding: '8px 14px' }}>
              Import CSV
              <input type="file" accept=".csv,text/csv" style={{ display: 'none' }} onChange={handleCSVSelect} />
            </label>
            <span style={{ fontSize: '0.8rem', color: 'var(--text-muted)' }}>
              CSV with Name, Description, Price, Category columns
            </span>
          </div>
        </div>

        {/* CSV Preview */}
        {csvPreview && (
          <div className="card" style={{ marginBottom: 24 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 14 }}>
              <div style={{ fontWeight: 700, fontSize: '1rem' }}>
                Preview ({csvPreview.length} items)
              </div>
              <div style={{ display: 'flex', gap: 8 }}>
                <button className="btn btn-primary" style={{ fontSize: '0.85rem', padding: '8px 16px' }}
                  disabled={importingCSV} onClick={importCSVItems}>
                  {importingCSV ? 'Importing...' : 'Import All'}
                </button>
                <button className="btn btn-secondary" style={{ fontSize: '0.85rem', padding: '8px 16px' }}
                  onClick={() => setCsvPreview(null)}>Cancel</button>
              </div>
            </div>
            <div style={{ maxHeight: 300, overflowY: 'auto' }}>
              {csvPreview.map((r, i) => (
                <div key={i} style={{
                  display: 'flex', gap: 12, padding: '8px 0',
                  borderBottom: i < csvPreview.length - 1 ? '1px solid var(--border)' : 'none',
                  fontSize: '0.85rem',
                }}>
                  <div style={{ flex: 2, fontWeight: 600 }}>{r.name}</div>
                  <div style={{ flex: 2, color: 'var(--text-muted)' }}>{r.description}</div>
                  <div style={{ width: 70, textAlign: 'right' }}>{r.price ? `$${r.price.toFixed(2)}` : ''}</div>
                  <div style={{ width: 90, color: 'var(--text-muted)' }}>{r.category}</div>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Category Filter */}
        {categories.length > 1 && (
          <div style={{ display: 'flex', gap: 8, marginBottom: 20, flexWrap: 'wrap' }}>
            <button onClick={() => setFilterCategory('all')} style={{
              padding: '6px 14px', borderRadius: 20, fontSize: '0.8rem', fontWeight: 600, cursor: 'pointer',
              border: 'none',
              background: filterCategory === 'all' ? 'rgba(255,255,255,0.15)' : 'rgba(255,255,255,0.05)',
              color: filterCategory === 'all' ? '#fff' : 'var(--text-muted)',
            }}>All</button>
            {categories.map(cat => (
              <button key={cat} onClick={() => setFilterCategory(cat)} style={{
                padding: '6px 14px', borderRadius: 20, fontSize: '0.8rem', fontWeight: 600, cursor: 'pointer',
                border: 'none',
                background: filterCategory === cat ? 'rgba(255,255,255,0.15)' : 'rgba(255,255,255,0.05)',
                color: filterCategory === cat ? '#fff' : 'var(--text-muted)',
              }}>{cat}</button>
            ))}
          </div>
        )}

        {loading ? (
          <div style={{ color: 'var(--text-muted)', padding: 40, textAlign: 'center' }}>Loading...</div>
        ) : items.length === 0 ? (
          <div className="card" style={{ textAlign: 'center', padding: 60 }}>
            <div style={{ fontSize: '1.2rem', fontWeight: 600, marginBottom: 8 }}>No items yet</div>
            <p style={{ color: 'var(--text-muted)', marginBottom: 20 }}>
              Add your menu items or services. Customers will see these when they scan your QR code.
            </p>
            <button className="btn btn-primary" onClick={openCreate}>+ Add Item</button>
          </div>
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
            {(filterCategory === 'all' ? categories : [filterCategory]).map(cat => (
              <div key={cat}>
                <div style={{ fontSize: '0.75rem', fontWeight: 600, color: 'var(--text-muted)', textTransform: 'uppercase', letterSpacing: '0.5px', marginBottom: 10, marginTop: 4 }}>
                  {cat}
                </div>
                <div className="card" style={{ padding: 0, overflow: 'hidden' }}>
                  {filteredItems.filter(i => i.category === cat).map((item, idx, arr) => (
                    <div key={item.id} style={{
                      display: 'flex', alignItems: 'center', gap: 14, padding: '14px 16px',
                      borderBottom: idx < arr.length - 1 ? '1px solid var(--border)' : 'none',
                      opacity: item.active ? 1 : 0.5,
                    }}>
                      {item.image_url ? (
                        <img src={item.image_url} alt="" style={{
                          width: 48, height: 48, borderRadius: 8, objectFit: 'cover', flexShrink: 0,
                        }} />
                      ) : (
                        <div style={{
                          width: 48, height: 48, borderRadius: 8, background: 'rgba(255,255,255,0.05)',
                          flexShrink: 0, display: 'flex', alignItems: 'center', justifyContent: 'center',
                          fontSize: '1.2rem', color: 'var(--text-muted)',
                        }}>▤</div>
                      )}
                      <div style={{ flex: 1, minWidth: 0 }}>
                        <div style={{ fontWeight: 600, fontSize: '0.9rem' }}>{item.name}</div>
                        {item.description && (
                          <div style={{ fontSize: '0.8rem', color: 'var(--text-muted)', marginTop: 2, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                            {item.description}
                          </div>
                        )}
                      </div>
                      {item.price != null && (
                        <div style={{ fontWeight: 700, fontSize: '0.9rem', flexShrink: 0 }}>
                          ${parseFloat(item.price).toFixed(2)}
                        </div>
                      )}
                      <div style={{ display: 'flex', gap: 6, flexShrink: 0 }}>
                        <button onClick={() => toggleActive(item)} style={{
                          background: 'none', border: 'none', cursor: 'pointer', fontSize: '0.75rem',
                          color: item.active ? 'var(--success)' : 'var(--text-muted)', padding: '4px 8px',
                        }}>{item.active ? 'Active' : 'Hidden'}</button>
                        <button className="btn btn-secondary" style={{ fontSize: '0.75rem', padding: '4px 10px' }}
                          onClick={() => openEdit(item)}>Edit</button>
                        <button style={{ background: 'none', border: 'none', color: 'var(--danger)', fontSize: '0.75rem', cursor: 'pointer', padding: '4px 8px' }}
                          onClick={() => handleDelete(item)}>Delete</button>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            ))}
          </div>
        )}
      </>}

      {/* Store Info Tab */}
      {tab === 'store' && (
        <div style={{ maxWidth: 520, display: 'flex', flexDirection: 'column', gap: 20 }}>
          {/* Locations (standalone, not inside the store form) */}
          <div className="card">
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 14 }}>
              <label style={{ fontSize: '0.9rem', fontWeight: 600 }}>Locations</label>
              <button type="button" className="btn btn-primary" style={{ fontSize: '0.85rem', padding: '8px 16px' }}
                onClick={openLocationCreate}>
                + Add Location
              </button>
            </div>
            {locationError && <p role="alert" style={{ color: 'var(--danger)', fontSize: '0.85rem', margin: '0 0 14px' }}>{locationError}</p>}
            <p style={{ color: 'var(--text-muted)', fontSize: '0.8rem', marginBottom: 16, marginTop: -8 }}>
              Add your store locations. Customers will see these when they tap Locations on the scan page.
            </p>

            {showLocationForm && (
              <form onSubmit={handleLocationSubmit} style={{
                padding: 16, borderRadius: 8, background: 'var(--bg)',
                border: '1px solid var(--border)', marginBottom: 16,
                display: 'flex', flexDirection: 'column', gap: 10,
              }}>
                <div>
                  <label style={{ display: 'block', fontSize: '0.8rem', color: 'var(--text-muted)', marginBottom: 4 }}>Location Name</label>
                  <input className="input" placeholder="e.g. Downtown, Encinitas, Main Street" value={locationForm.name}
                    onChange={e => setLocationForm({ ...locationForm, name: e.target.value })} required />
                </div>
                <div>
                  <label style={{ display: 'block', fontSize: '0.8rem', color: 'var(--text-muted)', marginBottom: 4 }}>Address</label>
                  <input className="input" placeholder="123 Main St, City, State" value={locationForm.address}
                    onChange={e => setLocationForm({ ...locationForm, address: e.target.value })} />
                </div>
                <div>
                  <label style={{ display: 'block', fontSize: '0.8rem', color: 'var(--text-muted)', marginBottom: 4 }}>Phone</label>
                  <input className="input" placeholder="(555) 123-4567" value={locationForm.phone}
                    onChange={e => setLocationForm({ ...locationForm, phone: e.target.value })} />
                </div>
                <div style={{ display: 'flex', gap: 8 }}>
                  <button type="submit" className="btn btn-primary" style={{ padding: '8px 20px' }} disabled={locationSaving}>
                    {locationSaving ? 'Saving...' : editingLocation ? 'Save' : 'Add'}
                  </button>
                  <button type="button" className="btn btn-secondary" style={{ padding: '8px 16px' }}
                    onClick={() => { setShowLocationForm(false); setEditingLocation(null) }}>Cancel</button>
                </div>
              </form>
            )}

            {locations.length === 0 && !showLocationForm ? (
              <div style={{ color: 'var(--text-muted)', fontSize: '0.85rem', textAlign: 'center', padding: '12px 0' }}>
                No locations yet. Add your first location.
              </div>
            ) : (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 0 }}>
                {locations.map((loc, idx) => (
                  <div key={loc.id} style={{
                    display: 'flex', alignItems: 'center', gap: 12, padding: '12px 0',
                    borderBottom: idx < locations.length - 1 ? '1px solid var(--border)' : 'none',
                  }}>
                    <div style={{ flex: 1, minWidth: 0 }}>
                      <div style={{ fontWeight: 600, fontSize: '0.9rem' }}>{loc.name}</div>
                      {loc.address && (
                        <div style={{ fontSize: '0.8rem', color: 'var(--text-muted)', marginTop: 2 }}>{loc.address}</div>
                      )}
                      {loc.phone && (
                        <div style={{ fontSize: '0.8rem', color: 'var(--text-muted)', marginTop: 1 }}>{loc.phone}</div>
                      )}
                    </div>
                    <div style={{ display: 'flex', gap: 6, flexShrink: 0 }}>
                      <button type="button" className="btn btn-secondary" style={{ fontSize: '0.75rem', padding: '4px 10px' }}
                        onClick={() => openLocationEdit(loc)}>Edit</button>
                      <button type="button" style={{ background: 'none', border: 'none', color: 'var(--danger)', fontSize: '0.75rem', cursor: 'pointer', padding: '4px 8px' }}
                        onClick={() => handleLocationDelete(loc)}>Delete</button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          <form onSubmit={handleSaveStore} style={{ display: 'flex', flexDirection: 'column', gap: 20 }}>
            {/* Contact + Video */}
            <div className="card" style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
              <div>
                <label style={{ display: 'block', fontSize: '0.9rem', fontWeight: 600, marginBottom: 6 }}>Contact Email</label>
                <input className="input" type="email" placeholder="hello@yourstore.com" value={storeForm.store_email}
                  onChange={e => setStoreForm({ ...storeForm, store_email: e.target.value })} />
                <p style={{ color: 'var(--text-muted)', fontSize: '0.75rem', marginTop: 4 }}>
                  Optional. Shown as "Email Us" on your scan page so customers can reach you.
                </p>
              </div>
              <div>
                <label style={{ display: 'block', fontSize: '0.9rem', fontWeight: 600, marginBottom: 6 }}>Video URL</label>
                <input className="input" placeholder="YouTube or Vimeo link" value={storeForm.store_video_url}
                  onChange={e => setStoreForm({ ...storeForm, store_video_url: e.target.value })} />
                <p style={{ color: 'var(--text-muted)', fontSize: '0.75rem', marginTop: 4 }}>
                  Optional. Shown on your scan page if provided.
                </p>
              </div>
            </div>

            {/* Hours */}
            <div className="card">
              <label style={{ display: 'block', fontSize: '0.9rem', fontWeight: 600, marginBottom: 6 }}>Hours</label>
              {locations.length > 0 && (
                <>
                  <p style={{ color: 'var(--text-muted)', fontSize: '0.75rem', marginBottom: 12 }}>
                    Set hours for each location, or use Default for all.
                  </p>
                  <div style={{ display: 'flex', gap: 6, marginBottom: 14, flexWrap: 'wrap' }}>
                    <button onClick={() => loadHours(null)} style={{
                      padding: '5px 12px', borderRadius: 16, fontSize: '0.8rem', fontWeight: 600, cursor: 'pointer',
                      border: 'none',
                      background: hoursLocationId === null ? 'rgba(255,255,255,0.15)' : 'rgba(255,255,255,0.05)',
                      color: hoursLocationId === null ? '#fff' : 'var(--text-muted)',
                    }}>Default</button>
                    {locations.map(loc => (
                      <button key={loc.id} onClick={() => loadHours(loc.id)} style={{
                        padding: '5px 12px', borderRadius: 16, fontSize: '0.8rem', fontWeight: 600, cursor: 'pointer',
                        border: 'none',
                        background: hoursLocationId === loc.id ? 'rgba(255,255,255,0.15)' : 'rgba(255,255,255,0.05)',
                        color: hoursLocationId === loc.id ? '#fff' : 'var(--text-muted)',
                      }}>{loc.name}</button>
                    ))}
                  </div>
                </>
              )}
              <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                {hours.map(h => (
                  <div key={h.day_of_week} style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                    <div style={{ width: 90, fontSize: '0.85rem', fontWeight: 500 }}>{dayNames[h.day_of_week]}</div>
                    <div onClick={() => updateHour(h.day_of_week, 'closed', !h.closed)} style={{
                      width: 40, height: 22, borderRadius: 11, cursor: 'pointer',
                      background: !h.closed ? 'var(--success)' : '#3F3F46',
                      position: 'relative', transition: 'background 0.2s', flexShrink: 0,
                    }}>
                      <div style={{
                        width: 16, height: 16, borderRadius: '50%', background: 'white',
                        position: 'absolute', top: 3, left: !h.closed ? 21 : 3, transition: 'left 0.2s',
                      }} />
                    </div>
                    {!h.closed ? (
                      <div style={{ display: 'flex', alignItems: 'center', gap: 6, flex: 1 }}>
                        <input type="time" value={h.open_time || '09:00'}
                          onChange={e => updateHour(h.day_of_week, 'open_time', e.target.value)}
                          style={{
                            background: 'rgba(255,255,255,0.05)', border: '1px solid var(--border)',
                            borderRadius: 6, padding: '4px 8px', color: '#FAFAFA', fontSize: '0.8rem',
                          }} />
                        <span style={{ color: 'var(--text-muted)', fontSize: '0.8rem' }}>to</span>
                        <input type="time" value={h.close_time || '17:00'}
                          onChange={e => updateHour(h.day_of_week, 'close_time', e.target.value)}
                          style={{
                            background: 'rgba(255,255,255,0.05)', border: '1px solid var(--border)',
                            borderRadius: 6, padding: '4px 8px', color: '#FAFAFA', fontSize: '0.8rem',
                          }} />
                      </div>
                    ) : (
                      <span style={{ color: 'var(--text-muted)', fontSize: '0.8rem' }}>Closed</span>
                    )}
                  </div>
                ))}
              </div>
            </div>

            <button type="submit" className="btn btn-primary" disabled={storeSaving}>
              {storeSaving ? 'Saving...' : storeSaved ? 'Saved!' : 'Save Store Info'}
            </button>
          </form>

        </div>
      )}

      {/* The bill changes with this location: show the new total and ask */}
      {locationQuote && (() => {
        const { action, loc, quote } = locationQuote
        const adding = action === 'add'
        const usd = (cents) => `$${(cents / 100).toLocaleString()}`
        const diff = usd(Math.abs(quote.total - quote.current_total))
        const close = () => { if (!locationSaving) setLocationQuote(null) }
        return (
          <div style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.7)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 50 }} onClick={close}>
            <div role="dialog" aria-modal="true" aria-labelledby="location-bill-title" className="card" style={{ width: 440, maxWidth: '92vw' }} onClick={e => e.stopPropagation()}>
              <h2 id="location-bill-title" style={{ fontSize: '1.15rem', fontWeight: 700, margin: '0 0 14px' }}>
                {adding ? `Add ${locationForm.name.trim()}?` : `Delete ${loc.name}?`}
              </h2>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', gap: 12, padding: '14px 0', borderTop: '1px solid var(--border)', borderBottom: '1px solid var(--border)' }}>
                <span style={{ color: 'var(--text-muted)', fontSize: '0.9rem' }}>{quote.quantity} location{quote.quantity === 1 ? '' : 's'} at {usd(quote.unit_amount)} each</span>
                <span style={{ fontWeight: 700, fontSize: '1.3rem' }}>{usd(quote.total)}<span style={{ color: 'var(--text-muted)', fontWeight: 400, fontSize: '0.85rem' }}>/mo</span></span>
              </div>
              <p style={{ color: 'var(--text-muted)', fontSize: '0.88rem', lineHeight: 1.55, margin: '14px 0 20px' }}>
                Your plan is {usd(quote.current_total)}/mo now. {quote.trialing && quote.trial_ends_at
                  ? `Nothing is charged until your free trial ends on ${new Date(quote.trial_ends_at).toLocaleDateString(undefined, { month: 'long', day: 'numeric' })}.`
                  : adding ? 'Your next bill also includes the rest of this month for the new location.' : 'The unused part of this month comes off your next bill.'}
                {!adding && ' Its hours are deleted too.'}
              </p>
              <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
                <button type="button" className="btn btn-primary" style={{ padding: '10px 20px' }} disabled={locationSaving} onClick={() => changeBilledLocation(action, loc, quote)}>
                  {locationSaving ? 'Saving...' : adding ? `Add for ${diff}/mo more` : `Delete and save ${diff}/mo`}
                </button>
                <button type="button" className="btn btn-secondary" style={{ padding: '10px 20px' }} disabled={locationSaving} onClick={close}>Cancel</button>
              </div>
            </div>
          </div>
        )
      })()}

      {/* Create/Edit Modal */}
      {showModal && (
        <div style={{
          position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.7)',
          display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 50,
        }} onClick={() => { setShowModal(false); setEditingItem(null) }}>
          <div className="card" style={{ width: 480, maxWidth: '95vw', maxHeight: '90vh', overflow: 'auto' }}
            onClick={e => e.stopPropagation()}>
            <h2 style={{ fontSize: '1.2rem', fontWeight: 700, marginBottom: 20 }}>
              {editingItem ? 'Edit Item' : 'Add Item'}
            </h2>
            <form onSubmit={handleSubmit} style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
              <div>
                <label style={{ display: 'block', fontSize: '0.85rem', color: 'var(--text-muted)', marginBottom: 6 }}>Name</label>
                <input className="input" placeholder="e.g. Flat White, Haircut, Fish Tacos" value={form.name}
                  onChange={e => setForm({ ...form, name: e.target.value })} required />
              </div>
              <div>
                <label style={{ display: 'block', fontSize: '0.85rem', color: 'var(--text-muted)', marginBottom: 6 }}>Description</label>
                <textarea className="input" placeholder="Optional description" value={form.description}
                  onChange={e => setForm({ ...form, description: e.target.value })} rows={2}
                  style={{ resize: 'vertical' }} />
              </div>
              <div style={{ display: 'flex', gap: 12 }}>
                <div style={{ flex: 1 }}>
                  <label style={{ display: 'block', fontSize: '0.85rem', color: 'var(--text-muted)', marginBottom: 6 }}>Price</label>
                  <input className="input" type="number" step="0.01" min="0" placeholder="0.00" value={form.price}
                    onChange={e => setForm({ ...form, price: e.target.value })} />
                </div>
                <div style={{ flex: 1 }}>
                  <label style={{ display: 'block', fontSize: '0.85rem', color: 'var(--text-muted)', marginBottom: 6 }}>Category</label>
                  <input className="input" placeholder="e.g. Drinks, Mains, Services" value={form.category}
                    onChange={e => setForm({ ...form, category: e.target.value })}
                    list="category-options" />
                  <datalist id="category-options">
                    {categories.map(c => <option key={c} value={c} />)}
                  </datalist>
                </div>
              </div>
              <div>
                <label style={{ display: 'block', fontSize: '0.85rem', color: 'var(--text-muted)', marginBottom: 6 }}>Image</label>
                <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
                  {imagePreview ? (
                    <img src={imagePreview} alt="" style={{ width: 56, height: 56, borderRadius: 8, objectFit: 'cover' }} />
                  ) : (
                    <div style={{
                      width: 56, height: 56, borderRadius: 8, background: 'rgba(255,255,255,0.05)',
                      display: 'flex', alignItems: 'center', justifyContent: 'center',
                      fontSize: '0.7rem', color: 'var(--text-muted)',
                    }}>No image</div>
                  )}
                  <label style={{
                    display: 'inline-block', padding: '8px 14px', borderRadius: 8,
                    background: 'var(--bg)', border: '1px solid var(--border)',
                    color: 'var(--text-muted)', fontSize: '0.8rem', cursor: 'pointer',
                  }}>
                    Upload
                    <input type="file" accept="image/*" onChange={handleImageSelect} style={{ display: 'none' }} />
                  </label>
                  {imagePreview && (
                    <button type="button" onClick={() => { setImageFile(null); setImagePreview(null); setForm({ ...form, image_url: '' }) }}
                      style={{ background: 'none', border: 'none', color: 'var(--danger)', fontSize: '0.8rem', cursor: 'pointer' }}>
                      Remove
                    </button>
                  )}
                </div>
              </div>
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '8px 0' }}>
                <label style={{ fontSize: '0.85rem', color: 'var(--text-muted)' }}>Active</label>
                <div onClick={() => setForm({ ...form, active: !form.active })} style={{
                  width: 52, height: 28, borderRadius: 14, cursor: 'pointer',
                  background: form.active ? 'var(--success)' : '#3F3F46',
                  position: 'relative', transition: 'background 0.2s',
                }}>
                  <div style={{
                    width: 22, height: 22, borderRadius: '50%', background: 'white',
                    position: 'absolute', top: 3, left: form.active ? 27 : 3, transition: 'left 0.2s',
                  }} />
                </div>
              </div>
              <div style={{ display: 'flex', gap: 12, marginTop: 8 }}>
                <button type="button" className="btn btn-secondary" style={{ flex: 1 }}
                  onClick={() => { setShowModal(false); setEditingItem(null) }}>Cancel</button>
                <button type="submit" className="btn btn-primary" style={{ flex: 1 }} disabled={saving}>
                  {saving ? 'Saving...' : editingItem ? 'Save Changes' : 'Add Item'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  )
}
