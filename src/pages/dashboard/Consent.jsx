import { useState, useEffect, useCallback } from 'react'
import { supabase } from '../../lib/supabase'
import { getKit, isLightColor, kitFontUrl } from '../../lib/kits'
import { DEFAULT_CONSENT_CONTENT } from '../../lib/consentForm'
import { downloadConsentPdf, answerText, formatDate, formatPhone } from '../../lib/consentPdf'
import TwoStepGate from '../../components/TwoStepGate'
import ConsentForm from '../../components/ConsentForm'

async function api(brandId, action, extra = {}) {
  const { data: { session } } = await supabase.auth.getSession()
  const res = await fetch('/.netlify/functions/consent-admin', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${session?.access_token || ''}` },
    body: JSON.stringify({ brand_id: brandId, action, ...extra }),
  })
  const data = await res.json().catch(() => ({}))
  if (!res.ok) throw new Error(data.error || 'Something went wrong. Try again in a moment.')
  return data
}

const muted = { color: 'var(--text-muted)', fontSize: '0.85rem', lineHeight: 1.55 }
const labelStyle = { display: 'block', fontSize: '0.8rem', color: 'var(--text-muted)', marginBottom: 6 }
const h3 = { fontSize: '1rem', fontWeight: 700, margin: 0 }

export default function Consent({ brand }) {
  const [tab, setTab] = useState('records')
  if (!brand?.id) return null

  return (
    <div>
      <div style={{ marginBottom: 24 }}>
        <h1 style={{ fontSize: '1.8rem', fontWeight: 700 }}>Consent Forms</h1>
        <p style={{ ...muted, fontSize: '0.9rem', marginTop: 4 }}>Customers scan, sign and add their license. You keep the record.</p>
      </div>
      {brand.id === 'demo' ? (
        <p style={muted}>Sign in to use consent forms.</p>
      ) : brand.business_type !== 'storefront' ? (
        <p style={muted}>Consent forms are for storefronts.</p>
      ) : (
        <TwoStepGate>
          <div role="tablist" style={{ display: 'flex', gap: 8, marginBottom: 20 }}>
            {[['records', 'Signed forms'], ['form', 'Edit form']].map(([k, l]) => (
              <button key={k} role="tab" aria-selected={tab === k} onClick={() => setTab(k)} className={tab === k ? 'btn btn-primary' : 'btn btn-secondary'} style={{ padding: '9px 18px', fontSize: '0.88rem' }}>{l}</button>
            ))}
          </div>
          {tab === 'records' ? <Records brand={brand} onEdit={() => setTab('form')} /> : <Editor brand={brand} />}
        </TwoStepGate>
      )}
    </div>
  )
}

// ---------- Signed forms ----------

function Records({ brand, onEdit }) {
  const [search, setSearch] = useState('')
  const [query, setQuery] = useState('')
  const [page, setPage] = useState(0)
  const [result, setResult] = useState(null)
  const [error, setError] = useState('')
  const [openId, setOpenId] = useState(null)

  useEffect(() => {
    const t = setTimeout(() => { setQuery(search); setPage(0) }, 300)
    return () => clearTimeout(t)
  }, [search])

  const load = useCallback(async () => {
    try {
      setResult(await api(brand.id, 'list', { search: query, page }))
      setError('')
    } catch (err) { setError(err.message) }
  }, [brand.id, query, page])
  useEffect(() => { load() }, [load])

  if (openId) return <Record brand={brand} id={openId} onBack={() => { setOpenId(null); load() }} />

  return (
    <div style={{ maxWidth: 760 }}>
      <div style={{ display: 'flex', gap: 10, marginBottom: 16 }}>
        <input className="input" aria-label="Search by name" placeholder="Search by name" value={search} onChange={e => setSearch(e.target.value)} style={{ flex: 1 }} />
        <button className="btn btn-secondary" onClick={load}>Refresh</button>
      </div>
      {error && <p role="alert" style={{ color: 'var(--danger)', fontSize: '0.88rem', marginBottom: 14 }}>{error}</p>}
      {!result ? (!error && <p style={muted}>Loading...</p>) : result.records.length === 0 ? (
        <div className="card" style={{ padding: 28 }}>
          <h3 style={h3}>{query ? 'No matches' : 'No signed forms yet'}</h3>
          <p style={{ ...muted, margin: '6px 0 0' }}>
            {query ? 'Try just the first or last name.' : 'Turn your form on, then have a customer scan your counter QR code.'}
          </p>
          {!query && <button className="btn btn-primary" onClick={onEdit} style={{ marginTop: 16 }}>Set up the form</button>}
        </div>
      ) : (
        <>
          <div className="card" style={{ padding: 0, overflow: 'hidden' }}>
            {result.records.map((r, i) => (
              <button key={r.id} onClick={() => setOpenId(r.id)} style={{
                display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 14, width: '100%', padding: '15px 18px', textAlign: 'left',
                background: 'none', border: 'none', borderTop: i ? '1px solid var(--border)' : 'none', color: 'var(--text)', cursor: 'pointer', fontFamily: 'inherit',
              }}>
                <span style={{ minWidth: 0 }}>
                  <span style={{ display: 'block', fontWeight: 600, fontSize: '0.95rem' }}>{r.first_name} {r.last_name}</span>
                  <span style={{ ...muted, fontSize: '0.8rem' }}>{new Date(r.signed_at).toLocaleString([], { dateStyle: 'medium', timeStyle: 'short' })}</span>
                </span>
                <span style={{ flexShrink: 0, fontSize: '0.8rem', fontWeight: 600, color: r.id_checked_at ? 'var(--success)' : '#F59E0B' }}>
                  {r.id_checked_at ? 'ID checked' : 'Check ID'}
                </span>
              </button>
            ))}
          </div>
          {result.total > result.pageSize && (
            <div style={{ display: 'flex', alignItems: 'center', gap: 12, marginTop: 14 }}>
              <button className="btn btn-secondary" disabled={page === 0} onClick={() => setPage(page - 1)}>Newer</button>
              <span style={muted}>{page * result.pageSize + 1} to {Math.min(result.total, (page + 1) * result.pageSize)} of {result.total}</span>
              <button className="btn btn-secondary" disabled={(page + 1) * result.pageSize >= result.total} onClick={() => setPage(page + 1)}>Older</button>
            </div>
          )}
        </>
      )}
    </div>
  )
}

function Record({ brand, id, onBack }) {
  const [data, setData] = useState(null)
  const [error, setError] = useState('')
  const [checker, setChecker] = useState('')
  const [busy, setBusy] = useState('')

  const load = useCallback(() => {
    setError('')
    api(brand.id, 'view', { record_id: id }).then(setData, err => setError(err.message))
  }, [brand.id, id])
  useEffect(() => { load() }, [load])

  const run = async (name, fn) => {
    setBusy(name)
    setError('')
    try { await fn() } catch (err) { setError(err.message) }
    setBusy('')
  }

  const checkId = () => run('check', async () => {
    const res = await api(brand.id, 'check_id', { record_id: id, checked_by: checker })
    setData(d => ({ ...d, record: { ...d.record, ...res } }))
  })
  const pdf = () => run('pdf', async () => {
    const res = await fetch(data.signatureUrl)
    if (!res.ok) throw new Error('This page has been open a while. Go back, open the record again, then download.')
    const blob = await res.blob()
    const signatureDataUrl = await new Promise((resolve, reject) => {
      const reader = new FileReader()
      reader.onload = () => resolve(reader.result)
      reader.onerror = reject
      reader.readAsDataURL(blob)
    })
    await downloadConsentPdf({ shopName: brand.name, record: data.record, signatureDataUrl })
  })
  const remove = () => {
    if (!window.confirm(`Permanently delete the signed form and license photo for ${data.record.first_name} ${data.record.last_name}? This can't be undone. Check how long your state requires you to keep it first.`)) return
    run('delete', async () => { await api(brand.id, 'delete', { record_id: id }); onBack() })
  }

  const back = <button className="btn btn-secondary" onClick={onBack} style={{ marginBottom: 18, padding: '8px 16px', fontSize: '0.85rem' }}>← All signed forms</button>
  const problem = error && <p role="alert" style={{ color: 'var(--danger)', fontSize: '0.88rem', marginBottom: 14 }}>{error}</p>
  if (!data) return <div>{back}{problem || <p style={muted}>Loading...</p>}</div>

  const { record: r, photoUrl, signatureUrl } = data
  const form = r.form_snapshot
  const flagged = form.questions.filter(q => r.answers[q.id]?.value === 'yes')
  const rest = form.questions.filter(q => !flagged.includes(q))
  const card = { padding: 20, display: 'flex', flexDirection: 'column', gap: 14 }

  return (
    <div style={{ maxWidth: 980 }}>
      {back}
      {problem}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-end', flexWrap: 'wrap', gap: 14, marginBottom: 18 }}>
        <div>
          <h2 style={{ fontSize: '1.45rem', fontWeight: 700, margin: 0 }}>{r.first_name} {r.last_name}</h2>
          <p style={{ ...muted, margin: '4px 0 0' }}>Signed {new Date(r.signed_at).toLocaleString([], { dateStyle: 'long', timeStyle: 'short' })}</p>
        </div>
        <button className="btn btn-primary" onClick={pdf} disabled={!!busy}>{busy === 'pdf' ? 'Preparing...' : 'Download PDF'}</button>
      </div>

      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(300px, 1fr))', gap: 16, alignItems: 'start' }}>
        <div style={{ display: 'grid', gap: 16 }}>
          <div className="card" style={card}>
            <h3 style={h3}>ID check</h3>
            {photoUrl
              ? <img src={photoUrl} alt={`License of ${r.first_name} ${r.last_name}`} style={{ width: '100%', borderRadius: 8, background: '#000', maxHeight: 340, objectFit: 'contain' }} />
              : <p style={{ ...muted, margin: 0 }}>No license photo was required for this form.</p>}
            <Facts rows={[['Date of birth', formatDate(r.date_of_birth)], ['Phone', formatPhone(r.phone)], ['Email', r.email || 'Not given']]} />
            {r.id_checked_at ? (
              <p style={{ margin: 0, fontSize: '0.88rem', fontWeight: 600, color: 'var(--success)' }}>
                Checked by {r.id_checked_by}, {new Date(r.id_checked_at).toLocaleString([], { dateStyle: 'medium', timeStyle: 'short' })}
              </p>
            ) : (
              <form onSubmit={e => { e.preventDefault(); checkId() }}>
                <label style={labelStyle} htmlFor="checker">Compare the ID to the person in front of you, then add your name</label>
                <div style={{ display: 'flex', gap: 8 }}>
                  <input id="checker" className="input" maxLength={80} placeholder="Your name" value={checker} onChange={e => setChecker(e.target.value)} style={{ flex: 1, minWidth: 0 }} />
                  <button className="btn btn-primary" disabled={!checker.trim() || !!busy}>{busy === 'check' ? 'Saving...' : 'ID checked'}</button>
                </div>
              </form>
            )}
          </div>
          <div className="card" style={card}>
            <h3 style={h3}>Signature</h3>
            <img src={signatureUrl} alt="Signature" style={{ width: '100%', background: '#fff', borderRadius: 8, maxHeight: 170, objectFit: 'contain' }} />
            <p style={{ ...muted, margin: 0 }}>{r.signature_name}</p>
          </div>
        </div>

        <div style={{ display: 'grid', gap: 16 }}>
          {flagged.length > 0 && (
            <div className="card" style={{ ...card, borderColor: '#F59E0B' }}>
              <h3 style={h3}>Answered yes</h3>
              {flagged.map(q => <Answer key={q.id} q={q} a={r.answers[q.id]} />)}
            </div>
          )}
          {rest.length > 0 && (
            <div className="card" style={card}>
              <h3 style={h3}>{flagged.length ? 'Other answers' : 'Answers'}</h3>
              {rest.map(q => <Answer key={q.id} q={q} a={r.answers[q.id]} />)}
            </div>
          )}
          {form.statements.length > 0 && (
            <div className="card" style={card}>
              <h3 style={h3}>Initialed</h3>
              {form.statements.map(s => (
                <div key={s.id} style={{ display: 'flex', gap: 12, fontSize: '0.86rem', lineHeight: 1.5 }}>
                  <strong style={{ flexShrink: 0, width: 28 }}>{r.initials[s.id]}</strong>
                  <span style={{ color: 'var(--text-muted)' }}>{s.text}</span>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      <button className="btn" onClick={remove} disabled={!!busy} style={{ marginTop: 24, color: 'var(--danger)', background: 'none', padding: '8px 0', fontSize: '0.85rem' }}>
        {busy === 'delete' ? 'Deleting...' : 'Delete this record'}
      </button>
    </div>
  )
}

function Facts({ rows }) {
  return (
    <dl style={{ margin: 0, display: 'grid', gap: 7 }}>
      {rows.map(([k, v]) => (
        <div key={k} style={{ display: 'flex', justifyContent: 'space-between', gap: 14, fontSize: '0.88rem' }}>
          <dt style={{ color: 'var(--text-muted)' }}>{k}</dt><dd style={{ margin: 0, textAlign: 'right', wordBreak: 'break-word' }}>{v}</dd>
        </div>
      ))}
    </dl>
  )
}

function Answer({ q, a }) {
  return (
    <div style={{ fontSize: '0.88rem', lineHeight: 1.5 }}>
      <div style={{ color: 'var(--text-muted)' }}>{q.text}</div>
      <div style={{ fontWeight: 600, wordBreak: 'break-word' }}>{answerText(q, a)}</div>
    </div>
  )
}

// ---------- Form editor ----------

function Editor({ brand }) {
  const [form, setForm] = useState(null)
  const [savedYears, setSavedYears] = useState(null)
  const [dirty, setDirty] = useState(false)
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState(null)
  const [preview, setPreview] = useState(false)

  useEffect(() => {
    api(brand.id, 'get_form').then(({ form: f }) => {
      setForm(f || { enabled: false, require_id_photo: true, retention_years: null, version: 0, content: DEFAULT_CONSENT_CONTENT })
      setSavedYears(f?.retention_years || null)
    }, err => setMessage({ error: true, text: err.message }))
  }, [brand.id])

  if (!form) return message ? <p role="alert" style={{ color: 'var(--danger)' }}>{message.text}</p> : <p style={muted}>Loading...</p>

  const change = (patch) => { setForm(f => ({ ...f, ...patch })); setDirty(true); setMessage(null) }
  const content = form.content
  const edit = (patch) => change({ content: { ...content, ...patch } })
  const editItem = (list, i, patch) => edit({ [list]: content[list].map((x, j) => (j === i ? { ...x, ...patch } : x)) })
  const removeItem = (list, i) => edit({ [list]: content[list].filter((_, j) => j !== i) })
  const moveItem = (list, i, by) => {
    const next = content[list].slice()
    const [x] = next.splice(i, 1)
    next.splice(i + by, 0, x)
    edit({ [list]: next })
  }
  const newId = (p) => `${p}${Date.now().toString(36)}`

  const save = async () => {
    if (savedYears && form.retention_years && form.retention_years < savedYears
      && !window.confirm(`Signed forms and license photos older than ${form.retention_years} ${form.retention_years === 1 ? 'year' : 'years'} will be permanently deleted within a day. Continue?`)) return
    setBusy(true)
    try {
      const { form: f } = await api(brand.id, 'save_form', {
        enabled: form.enabled, require_id_photo: form.require_id_photo, retention_years: form.retention_years, content,
      })
      setForm(f)
      setSavedYears(f.retention_years)
      setDirty(false)
      setMessage({ text: f.enabled ? 'Saved. The form is live on your counter QR code.' : 'Saved. The form is off, so customers can\'t see it yet.' })
    } catch (err) { setMessage({ error: true, text: err.message }) }
    setBusy(false)
  }

  const kit = getKit(brand.kit, brand)
  const theme = {
    bg: kit.bg, ink: kit.text, muted: kit.muted, line: kit.border, field: kit.card, light: isLightColor(kit.bg),
    accent: brand.accent_hex || '#FFFFFF', accentInk: brand.accent_ink_hex || '#000000',
    headingStyle: { fontFamily: `'${kit.font}', 'Inter', system-ui, sans-serif`, fontWeight: kit.weight, textTransform: kit.transform, letterSpacing: kit.tracking },
  }

  const card = { padding: 22, display: 'flex', flexDirection: 'column', gap: 16 }
  const small = { padding: '6px 11px', fontSize: '0.8rem' }
  const itemButtons = (list, i) => (
    <span style={{ display: 'flex', gap: 4 }}>
      <button type="button" className="btn btn-secondary" style={small} disabled={i === 0} onClick={() => moveItem(list, i, -1)} aria-label="Move up">↑</button>
      <button type="button" className="btn btn-secondary" style={small} disabled={i === content[list].length - 1} onClick={() => moveItem(list, i, 1)} aria-label="Move down">↓</button>
      <button type="button" className="btn btn-secondary" style={{ ...small, color: 'var(--danger)' }} onClick={() => removeItem(list, i)}>Remove</button>
    </span>
  )
  const row = { display: 'flex', flexDirection: 'column', gap: 10, paddingBottom: 16, borderBottom: '1px solid var(--border)' }
  const toggle = (checked, onChange, title, note) => (
    <label style={{ display: 'flex', gap: 12, alignItems: 'flex-start', cursor: 'pointer' }}>
      <input type="checkbox" checked={checked} onChange={e => onChange(e.target.checked)} style={{ width: 20, height: 20, marginTop: 2, flexShrink: 0, accentColor: '#22C55E' }} />
      <span><span style={{ display: 'block', fontWeight: 600, fontSize: '0.94rem' }}>{title}</span><span style={muted}>{note}</span></span>
    </label>
  )

  return (
    <div style={{ maxWidth: 760, display: 'flex', flexDirection: 'column', gap: 18 }}>
      <div className="card" style={card}>
        {toggle(form.enabled, v => change({ enabled: v }), 'Form is on', 'Adds the consent tile to the top of your counter scan page.')}
        {toggle(form.require_id_photo, v => change({ require_id_photo: v }), 'Require a license photo', 'Customers take a photo of the front of their license or ID. They can\'t sign without it.')}
        <div>
          <label style={labelStyle} htmlFor="keep">Keep signed forms and photos for</label>
          <select id="keep" className="input" value={form.retention_years || ''} onChange={e => change({ retention_years: Number(e.target.value) || null })} style={{ maxWidth: 240 }}>
            <option value="">Choose</option>
            {[1, 2, 3, 4, 5, 6, 7, 10, 15, 20, 25].map(y => <option key={y} value={y}>{y} {y === 1 ? 'year' : 'years'}</option>)}
          </select>
          <p style={{ ...muted, margin: '8px 0 0' }}>After that they're deleted automatically. States set their own rules on this, so check yours.</p>
        </div>
      </div>

      <p style={{ ...muted, margin: 0, padding: '12px 14px', border: '1px solid rgba(245,158,11,0.4)', borderRadius: 10 }}>
        The wording here is a starting point, not legal advice. Match it to your own form and have a lawyer check it before you turn it on.
      </p>

      <div className="card" style={card}>
        <div>
          <label style={labelStyle} htmlFor="title">Form title</label>
          <input id="title" className="input" maxLength={80} value={content.title} onChange={e => edit({ title: e.target.value })} />
        </div>
        <div>
          <label style={labelStyle} htmlFor="intro">Introduction</label>
          <textarea id="intro" className="input" rows={3} maxLength={2000} value={content.intro} onChange={e => edit({ intro: e.target.value })} style={{ resize: 'vertical' }} />
        </div>
        <p style={{ ...muted, margin: 0 }}>Name, date of birth, phone and email are always asked first. Customers must be 18 or older.</p>
      </div>

      <div className="card" style={card}>
        <h3 style={h3}>Questions</h3>
        {content.questions.map((q, i) => (
          <div key={q.id} style={row}>
            <textarea className="input" aria-label={`Question ${i + 1}`} rows={2} maxLength={1000} value={q.text} onChange={e => editItem('questions', i, { text: e.target.value })} style={{ resize: 'vertical' }} />
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 12, alignItems: 'center', justifyContent: 'space-between' }}>
              <span style={{ display: 'flex', gap: 14, alignItems: 'center' }}>
                <select className="input" aria-label="Answer type" value={q.type} onChange={e => editItem('questions', i, { type: e.target.value })} style={{ width: 'auto', padding: '7px 10px', fontSize: '0.85rem' }}>
                  <option value="yesno">Yes or no</option>
                  <option value="text">Written answer</option>
                </select>
                <label style={{ display: 'flex', gap: 7, alignItems: 'center', fontSize: '0.85rem', cursor: 'pointer' }}>
                  <input type="checkbox" checked={q.required} onChange={e => editItem('questions', i, { required: e.target.checked })} /> Required
                </label>
              </span>
              {itemButtons('questions', i)}
            </div>
          </div>
        ))}
        <button type="button" className="btn btn-secondary" style={{ alignSelf: 'flex-start' }} onClick={() => edit({ questions: [...content.questions, { id: newId('q'), type: 'yesno', text: '', required: true }] })}>Add question</button>
      </div>

      <div className="card" style={card}>
        <h3 style={h3}>Statements to initial</h3>
        {content.statements.map((s, i) => (
          <div key={s.id} style={row}>
            <textarea className="input" aria-label={`Statement ${i + 1}`} rows={2} maxLength={3000} value={s.text} onChange={e => editItem('statements', i, { text: e.target.value })} style={{ resize: 'vertical' }} />
            <div style={{ display: 'flex', justifyContent: 'flex-end' }}>{itemButtons('statements', i)}</div>
          </div>
        ))}
        <button type="button" className="btn btn-secondary" style={{ alignSelf: 'flex-start' }} onClick={() => edit({ statements: [...content.statements, { id: newId('s'), text: '' }] })}>Add statement</button>
      </div>

      <div className="card" style={card}>
        <div>
          <label style={labelStyle} htmlFor="closing">What they sign under</label>
          <textarea id="closing" className="input" rows={4} maxLength={4000} value={content.closing} onChange={e => edit({ closing: e.target.value })} style={{ resize: 'vertical' }} />
        </div>
      </div>

      <div style={{ position: 'sticky', bottom: 0, background: 'var(--bg)', padding: '14px 0', borderTop: '1px solid var(--border)' }}>
        {message && <p role="status" style={{ margin: '0 0 10px', fontSize: '0.88rem', color: message.error ? 'var(--danger)' : 'var(--success)' }}>{message.text}</p>}
        <div style={{ display: 'flex', gap: 10 }}>
          <button className="btn btn-primary" onClick={save} disabled={busy || (!dirty && form.version > 0)}>{busy ? 'Saving...' : 'Save form'}</button>
          <button className="btn btn-secondary" onClick={() => setPreview(true)}>Preview</button>
        </div>
      </div>

      {preview && kitFontUrl(kit.font) && <link href={kitFontUrl(kit.font)} rel="stylesheet" />}
      {preview && (
        <div style={{ position: 'fixed', inset: 0, zIndex: 100, background: 'rgba(0,0,0,0.75)', display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 16 }}>
          {/* transform keeps the full-screen form inside this phone frame */}
          <div style={{ width: 390, maxWidth: '100%', height: 760, maxHeight: '100%', borderRadius: 28, overflow: 'hidden', position: 'relative', transform: 'translateZ(0)', border: '3px solid #3F3F46' }}>
            <ConsentForm brand={brand} form={form} theme={theme} preview onClose={() => setPreview(false)} />
          </div>
        </div>
      )}
    </div>
  )
}
