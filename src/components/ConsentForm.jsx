import { useState, useRef, useEffect } from 'react'
import {
  ESIGN_TEXT, detailsProblem, answersProblem, initialsProblem, cleanAnswers, cleanInitials, phoneDigits,
} from '../lib/consentForm'
import { downloadConsentPdf } from '../lib/consentPdf'

/**
 * The customer's consent form: details and license, questions, initials,
 * signature. Nothing is kept on the phone, so a shared shop tablet never shows
 * one customer's answers to the next.
 *
 * theme: { bg, ink, muted, line, field, accent, accentInk, light, headingStyle }
 * preview: walk through every step without filling anything in or saving.
 */
export default function ConsentForm({ brand, form, theme, onClose, preview = false }) {
  const { content } = form
  const steps = [
    'details',
    ...(content.questions.length ? ['questions'] : []),
    ...(content.statements.length ? ['statements'] : []),
    'sign',
  ]
  const [step, setStep] = useState(0)
  const [details, setDetails] = useState({ firstName: '', lastName: '', dob: '', phone: '', email: '' })
  const [photo, setPhoto] = useState(null)
  const [photoBusy, setPhotoBusy] = useState(false)
  const [answers, setAnswers] = useState({})
  const [initials, setInitials] = useState({})
  const [signature, setSignature] = useState(null)
  const [signatureName, setSignatureName] = useState('')
  const [esign, setEsign] = useState(false)
  const [error, setError] = useState(null) // { id?, text }
  const [saving, setSaving] = useState(false)
  const [done, setDone] = useState(null)
  const recordId = useRef(newId())
  const scroller = useRef(null)
  const fileInput = useRef(null)

  const current = steps[step]
  const fullName = `${details.firstName} ${details.lastName}`.trim()
  const myInitials = `${details.firstName.trim()[0] || ''}${details.lastName.trim()[0] || ''}`.toUpperCase()

  useEffect(() => { scroller.current?.scrollTo(0, 0) }, [step, done])
  useEffect(() => {
    if (error?.id) document.getElementById(`consent-${error.id}`)?.scrollIntoView({ behavior: 'smooth', block: 'center' })
  }, [error])

  const problemHere = () => {
    if (current === 'details') {
      const text = detailsProblem(details)
      if (text) return { text }
      if (form.require_id_photo && !photo) return { text: 'Take a photo of the front of your license or ID.' }
    }
    if (current === 'questions') return answersProblem(content, answers)
    if (current === 'statements') return initialsProblem(content, initials)
    if (current === 'sign') {
      if (!signature) return { text: 'Sign in the box with your finger.' }
      if (!signatureName.trim()) return { text: 'Type your full name.' }
      if (!esign) return { text: 'Check the box to sign electronically.' }
    }
    return null
  }

  const next = () => {
    if (!preview) {
      const problem = problemHere()
      if (problem) { setError(problem); return }
    }
    setError(null)
    // Went back and changed their name: the old initials no longer count
    if (current === 'details' && Object.values(initials).some(v => v && v !== myInitials)) setInitials({})
    if (step < steps.length - 1) setStep(step + 1)
    else if (preview) onClose()
    else submit()
  }

  const submit = async () => {
    setSaving(true)
    try {
      const res = await fetch('/.netlify/functions/consent-submit', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          id: recordId.current, brand_id: brand.id, version: form.version,
          details, answers, initials, signature, signature_name: signatureName, esign, id_photo: photo,
        }),
      })
      const data = await res.json().catch(() => ({}))
      if (!res.ok || !data.success) {
        setError({ text: data.error || 'Your form was not saved. Check your connection and tap Sign again.' })
      } else {
        setPhoto(null)
        setDone(data.signed_at)
      }
    } catch {
      setError({ text: 'Your form was not saved. Check your connection and tap Sign again.' })
    }
    setSaving(false)
  }

  const saveCopy = async () => {
    try {
      await downloadConsentPdf({
        shopName: brand.name,
        signatureDataUrl: signature,
        record: {
          id: recordId.current, form_version: form.version, form_snapshot: { ...content, esign: ESIGN_TEXT },
          first_name: details.firstName.trim(), last_name: details.lastName.trim(), date_of_birth: details.dob,
          phone: phoneDigits(details.phone), email: details.email.trim(), answers: cleanAnswers(content, answers), initials: cleanInitials(content, initials),
          signature_name: signatureName.trim(), signed_at: done,
        },
      })
    } catch {
      setError({ text: 'Your copy could not be made on this phone. Ask the shop for one.' })
    }
  }

  const close = () => {
    const started = photo || signature || Object.values(details).some(Boolean)
    if (!preview && !done && started && !window.confirm('Leave this form? What you filled in will be lost.')) return
    onClose()
  }

  const onPhoto = async (e) => {
    const file = e.target.files?.[0]
    e.target.value = ''
    if (!file) return
    setPhotoBusy(true)
    setError(null)
    try {
      setPhoto(await shrinkPhoto(file))
    } catch {
      setError({ text: 'That photo could not be read. Please take it again.' })
    }
    setPhotoBusy(false)
  }

  // --- Styles ---
  const input = {
    width: '100%', boxSizing: 'border-box', background: theme.field, border: `1px solid ${theme.line}`, borderRadius: 12,
    padding: '14px', color: theme.ink, fontSize: 16, outline: 'none', fontFamily: 'inherit', colorScheme: theme.light ? 'light' : 'dark',
  }
  const label = { display: 'block', fontSize: '0.8rem', color: theme.muted, marginBottom: 6 }
  const h2 = { ...theme.headingStyle, fontSize: '1.45rem', margin: '0 0 6px', lineHeight: 1.15 }
  const lead = { color: theme.muted, fontSize: '0.9rem', lineHeight: 1.55, margin: '0 0 22px', whiteSpace: 'pre-wrap' }
  const primary = {
    flex: 1, padding: '16px', borderRadius: 14, border: 'none', background: theme.accent, color: theme.accentInk,
    fontWeight: 700, fontSize: '1rem', cursor: 'pointer', fontFamily: 'inherit',
  }
  const secondary = { ...primary, flex: '0 0 auto', background: 'transparent', color: theme.ink, border: `1px solid ${theme.line}`, padding: '16px 20px' }
  const bad = (id) => error?.id === id

  return (
    <div role="dialog" aria-modal="true" aria-label={content.title} style={{
      position: 'fixed', inset: 0, zIndex: 60, background: theme.bg, color: theme.ink,
      display: 'flex', flexDirection: 'column', maxWidth: 480, margin: '0 auto',
    }}>
      <div style={{ padding: '14px 18px 12px', borderBottom: `1px solid ${theme.line}` }}>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12 }}>
          <span style={{ fontWeight: 600, fontSize: '0.9rem' }}>{brand.name}{preview ? ' · Preview' : ''}</span>
          <button type="button" onClick={close} aria-label="Close" style={{
            width: 44, height: 44, margin: '-10px -12px -10px 0', background: 'none', border: 'none', color: theme.muted, cursor: 'pointer', fontSize: 20,
          }}>✕</button>
        </div>
        {!done && (
          <div aria-label={`Step ${step + 1} of ${steps.length}`} style={{ display: 'flex', gap: 5, marginTop: 10 }}>
            {steps.map((s, i) => (
              <div key={s} style={{ flex: 1, height: 4, borderRadius: 4, background: i <= step ? theme.accent : theme.line }} />
            ))}
          </div>
        )}
      </div>

      <div ref={scroller} style={{ flex: 1, overflowY: 'auto', padding: '22px 18px 28px' }}>
        {done ? (
          <div style={{ textAlign: 'center', paddingTop: 50 }}>
            <div style={{
              width: 68, height: 68, borderRadius: '50%', margin: '0 auto 20px', background: theme.accent, color: theme.accentInk,
              display: 'flex', alignItems: 'center', justifyContent: 'center',
            }}>
              <svg width="32" height="32" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round"><path d="M5 12.5l4.5 4.5L19 7.5" /></svg>
            </div>
            <h2 style={h2}>You're all set, {details.firstName.trim()}</h2>
            <p style={{ ...lead, maxWidth: 300, margin: '0 auto 26px' }}>
              {brand.name} has your signed form. Have your ID ready so they can check it.
            </p>
            <button type="button" onClick={saveCopy} style={{ ...secondary, width: '100%' }}>Save a copy</button>
          </div>
        ) : current === 'details' ? (
          <>
            <h2 style={h2}>{content.title}</h2>
            {content.intro && <p style={lead}>{content.intro}</p>}
            <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
                {[['firstName', 'First name', 'given-name'], ['lastName', 'Last name', 'family-name']].map(([k, l, auto]) => (
                  <label key={k} style={{ minWidth: 0 }}>
                    <span style={label}>{l}</span>
                    <input style={input} maxLength={80} autoComplete={auto} value={details[k]} onChange={e => setDetails({ ...details, [k]: e.target.value })} />
                  </label>
                ))}
              </div>
              <label>
                <span style={label}>Date of birth</span>
                <input style={{ ...input, minHeight: 50, WebkitAppearance: 'none' }} type="date" autoComplete="bday" value={details.dob} onChange={e => setDetails({ ...details, dob: e.target.value })} />
              </label>
              <label>
                <span style={label}>Phone</span>
                <input style={input} type="tel" autoComplete="tel" value={details.phone} onChange={e => setDetails({ ...details, phone: e.target.value })} />
              </label>
              <label>
                <span style={label}>Email (optional)</span>
                <input style={input} type="email" autoComplete="email" value={details.email} onChange={e => setDetails({ ...details, email: e.target.value })} />
              </label>

              {form.require_id_photo && (
                <div>
                  <span style={label}>Front of your license or ID</span>
                  <input ref={fileInput} type="file" accept="image/*" capture="environment" onChange={onPhoto} style={{ display: 'none' }} />
                  {photo ? (
                    <div style={{ border: `1px solid ${theme.line}`, borderRadius: 14, overflow: 'hidden' }}>
                      <img src={photo} alt="Your ID" style={{ display: 'block', width: '100%', maxHeight: 260, objectFit: 'contain', background: '#000' }} />
                      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10, padding: '6px 6px 6px 14px' }}>
                        <span style={{ fontSize: '0.82rem', color: theme.muted }}>Can you read every word?</span>
                        <button type="button" onClick={() => fileInput.current.click()} style={{ ...secondary, padding: '11px 16px', fontSize: '0.85rem' }}>Retake</button>
                      </div>
                    </div>
                  ) : (
                    <button type="button" onClick={() => fileInput.current.click()} disabled={photoBusy} style={{
                      width: '100%', padding: '26px 16px', borderRadius: 14, border: `1.5px dashed ${theme.muted}`, background: theme.field, color: theme.ink,
                      cursor: 'pointer', display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 10, fontFamily: 'inherit',
                    }}>
                      <svg width="30" height="30" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round">
                        <path d="M3 8a2 2 0 012-2h2.2l1.4-2h6.8l1.4 2H19a2 2 0 012 2v10a2 2 0 01-2 2H5a2 2 0 01-2-2V8z" /><circle cx="12" cy="13" r="3.8" />
                      </svg>
                      <span style={{ fontWeight: 700, fontSize: '0.95rem' }}>{photoBusy ? 'Reading photo...' : 'Take photo'}</span>
                    </button>
                  )}
                  <p style={{ fontSize: '0.76rem', color: theme.muted, lineHeight: 1.5, margin: '8px 0 0' }}>
                    Stored privately with this form so {brand.name} can confirm your age and identity. It is never used for marketing.
                    {form.retention_years ? ` This form and photo are deleted after ${form.retention_years} ${form.retention_years === 1 ? 'year' : 'years'}.` : ''}
                  </p>
                </div>
              )}
            </div>
          </>
        ) : current === 'questions' ? (
          <>
            <h2 style={h2}>A few questions</h2>
            <p style={lead}>Your answers go only to {brand.name}.</p>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 22 }}>
              {content.questions.map(q => {
                const a = answers[q.id] || {}
                const set = (patch) => { setAnswers({ ...answers, [q.id]: { ...a, ...patch } }); if (bad(q.id)) setError(null) }
                return (
                  <div key={q.id} id={`consent-${q.id}`} role="group" aria-label={q.text} style={bad(q.id) ? { outline: '2px solid #EF4444', outlineOffset: 8, borderRadius: 8 } : undefined}>
                    <div style={{ fontSize: '0.95rem', lineHeight: 1.45, marginBottom: 10 }}>
                      {q.text}{!q.required && <span style={{ color: theme.muted }}> (optional)</span>}
                    </div>
                    {q.type === 'text' ? (
                      <textarea aria-label={q.text} rows={2} maxLength={1000} style={{ ...input, resize: 'vertical' }} value={a.value || ''} onChange={e => set({ value: e.target.value })} />
                    ) : (
                      <>
                        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
                          {['no', 'yes'].map(v => (
                            <button key={v} type="button" aria-pressed={a.value === v} onClick={() => set({ value: v })} style={{
                              padding: '13px', borderRadius: 12, fontWeight: 700, fontSize: '0.95rem', cursor: 'pointer', fontFamily: 'inherit',
                              background: a.value === v ? theme.accent : theme.field, color: a.value === v ? theme.accentInk : theme.ink,
                              border: `1px solid ${a.value === v ? theme.accent : theme.line}`,
                            }}>{v === 'yes' ? 'Yes' : 'No'}</button>
                          ))}
                        </div>
                        {a.value === 'yes' && (
                          <textarea aria-label="Details" placeholder="Please explain" rows={2} maxLength={1000} style={{ ...input, marginTop: 10, resize: 'vertical' }} value={a.detail || ''} onChange={e => set({ detail: e.target.value })} />
                        )}
                      </>
                    )}
                  </div>
                )
              })}
            </div>
          </>
        ) : current === 'statements' ? (
          <>
            <h2 style={h2}>Read and initial</h2>
            <p style={lead}>Tap each box to add your initials once you've read it.</p>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
              {content.statements.map(s => {
                const on = !!initials[s.id]
                return (
                  <button key={s.id} id={`consent-${s.id}`} type="button" aria-pressed={on} onClick={() => {
                    setInitials({ ...initials, [s.id]: on ? '' : (myInitials || 'AB') })
                    if (bad(s.id)) setError(null)
                  }} style={{
                    display: 'flex', gap: 14, alignItems: 'center', textAlign: 'left', padding: 14, borderRadius: 14, cursor: 'pointer', fontFamily: 'inherit',
                    background: theme.field, color: theme.ink, border: `1px solid ${bad(s.id) ? '#EF4444' : on ? theme.accent : theme.line}`,
                  }}>
                    <span style={{
                      flexShrink: 0, width: 54, height: 54, borderRadius: 10, display: 'flex', alignItems: 'center', justifyContent: 'center',
                      fontWeight: 700, fontSize: on ? '1.1rem' : '0.68rem',
                      background: on ? theme.accent : 'transparent', color: on ? theme.accentInk : theme.muted,
                      border: on ? 'none' : `1.5px dashed ${theme.muted}`,
                    }}>{on ? initials[s.id] : 'Initial'}</span>
                    <span style={{ fontSize: '0.92rem', lineHeight: 1.5, whiteSpace: 'pre-wrap' }}>{s.text}</span>
                  </button>
                )
              })}
            </div>
          </>
        ) : (
          <>
            <h2 style={h2}>Sign</h2>
            <p style={{ ...lead, color: theme.ink }}>{content.closing}</p>
            <SignaturePad theme={theme} onChange={setSignature} />
            <label style={{ display: 'block', marginTop: 16 }}>
              <span style={label}>Type your full name</span>
              <input style={input} maxLength={160} placeholder={fullName} value={signatureName} onChange={e => setSignatureName(e.target.value)} />
            </label>
            <label style={{ display: 'flex', gap: 12, alignItems: 'flex-start', marginTop: 18, fontSize: '0.86rem', lineHeight: 1.5, cursor: 'pointer' }}>
              <input type="checkbox" checked={esign} onChange={e => setEsign(e.target.checked)} style={{ width: 22, height: 22, flexShrink: 0, accentColor: theme.accent }} />
              {ESIGN_TEXT}
            </label>
          </>
        )}
      </div>

      <div style={{ padding: '12px 18px calc(16px + env(safe-area-inset-bottom))', borderTop: `1px solid ${theme.line}` }}>
        {error && <div role="alert" style={{ color: theme.light ? '#B91C1C' : '#FCA5A5', fontSize: '0.86rem', marginBottom: 10, lineHeight: 1.45 }}>{error.text}</div>}
        <div style={{ display: 'flex', gap: 10 }}>
          {done
            ? <button type="button" onClick={onClose} style={primary}>Done</button>
            : (
              <>
                {step > 0 && <button type="button" disabled={saving} onClick={() => { setError(null); setSignature(null); setStep(step - 1) }} style={secondary}>Back</button>}
                <button type="button" onClick={next} disabled={saving || photoBusy} style={{ ...primary, opacity: saving ? 0.6 : 1 }}>
                  {current === 'sign' ? (preview ? 'Close preview' : saving ? 'Saving...' : 'Sign') : 'Continue'}
                </button>
              </>
            )}
        </div>
      </div>
    </div>
  )
}

// Always dark ink on white, whatever the shop's colors, so it prints cleanly
function SignaturePad({ theme, onChange }) {
  const canvas = useRef(null)
  const last = useRef(null)
  const inked = useRef(0)
  const [empty, setEmpty] = useState(true)

  const reset = () => {
    const c = canvas.current
    const ratio = 2
    c.width = c.offsetWidth * ratio
    c.height = c.offsetHeight * ratio
    const ctx = c.getContext('2d')
    ctx.scale(ratio, ratio)
    ctx.fillStyle = '#fff'
    ctx.fillRect(0, 0, c.width, c.height)
    ctx.strokeStyle = '#111'
    ctx.lineWidth = 2.4
    ctx.lineCap = 'round'
    ctx.lineJoin = 'round'
    inked.current = 0
    setEmpty(true)
    onChange(null)
  }
  useEffect(() => { reset() }, []) // eslint-disable-line react-hooks/exhaustive-deps

  const at = (e) => {
    const c = canvas.current
    const r = c.getBoundingClientRect()
    // The dashboard preview can be scaled, so map back to canvas units
    return { x: (e.clientX - r.left) * (c.offsetWidth / r.width), y: (e.clientY - r.top) * (c.offsetHeight / r.height) }
  }
  const down = (e) => {
    e.preventDefault()
    try { canvas.current.setPointerCapture(e.pointerId) } catch { /* pointer already gone */ }
    last.current = at(e)
    setEmpty(false)
  }
  const drag = (e) => {
    if (!last.current) return
    const p = at(e)
    const ctx = canvas.current.getContext('2d')
    ctx.beginPath()
    ctx.moveTo(last.current.x, last.current.y)
    ctx.lineTo(p.x, p.y)
    ctx.stroke()
    inked.current += Math.hypot(p.x - last.current.x, p.y - last.current.y)
    last.current = p
  }
  const up = () => {
    if (!last.current) return
    last.current = null
    // A stray tap isn't a signature
    if (inked.current > 40) onChange(canvas.current.toDataURL('image/png'))
  }

  return (
    <div style={{ position: 'relative' }}>
      <canvas ref={canvas} aria-label="Sign here" onPointerDown={down} onPointerMove={drag} onPointerUp={up} onPointerCancel={up}
        style={{ display: 'block', width: '100%', height: 170, borderRadius: 14, border: `1px solid ${theme.line}`, touchAction: 'none', cursor: 'crosshair', background: '#fff' }} />
      <div aria-hidden="true" style={{ position: 'absolute', left: 22, right: 22, bottom: 40, borderBottom: '1px solid #C4C4C4', pointerEvents: 'none' }} />
      {empty
        ? <div style={{ position: 'absolute', left: 22, bottom: 16, fontSize: '0.8rem', color: '#6B6B6B', pointerEvents: 'none' }}>Sign with your finger</div>
        : <button type="button" onClick={reset} style={{ position: 'absolute', right: 6, top: 6, padding: '10px 14px', background: 'none', border: 'none', color: '#444', fontSize: '0.82rem', fontWeight: 600, cursor: 'pointer' }}>Clear</button>}
    </div>
  )
}

function newId() {
  if (crypto.randomUUID) return crypto.randomUUID()
  const b = crypto.getRandomValues(new Uint8Array(16))
  b[6] = (b[6] & 0x0f) | 0x40
  b[8] = (b[8] & 0x3f) | 0x80
  const h = [...b].map(x => x.toString(16).padStart(2, '0')).join('')
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20)}`
}

// Redrawing the photo keeps it small and drops the GPS location phones embed
async function shrinkPhoto(file) {
  const url = URL.createObjectURL(file)
  try {
    const img = new Image()
    img.src = url
    await img.decode()
    for (const max of [1800, 1300]) {
      const scale = Math.min(1, max / Math.max(img.naturalWidth, img.naturalHeight))
      const c = document.createElement('canvas')
      c.width = Math.round(img.naturalWidth * scale)
      c.height = Math.round(img.naturalHeight * scale)
      c.getContext('2d').drawImage(img, 0, 0, c.width, c.height)
      const data = c.toDataURL('image/jpeg', 0.85)
      if (data.length < 3_500_000) return data
    }
    throw new Error('too large')
  } finally {
    URL.revokeObjectURL(url)
  }
}
