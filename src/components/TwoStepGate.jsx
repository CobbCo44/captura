import { useState, useEffect } from 'react'
import { supabase } from '../lib/supabase'

/**
 * Shows its children only after a two-step login (authenticator app code).
 * First visit walks the owner through setting it up. The server checks the
 * same thing, so this is the friendly half of the lock, not the lock itself.
 */
export default function TwoStepGate({ children }) {
  const [state, setState] = useState('loading') // loading | setup | scan | code | open | error
  const [factorId, setFactorId] = useState(null)
  const [setup, setSetup] = useState(null) // { qr, secret }
  const [code, setCode] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  const check = async () => {
    setState('loading')
    try {
      const { data: level, error: levelError } = await supabase.auth.mfa.getAuthenticatorAssuranceLevel()
      if (levelError) throw levelError
      if (level.currentLevel === 'aal2') { setState('open'); return }
      const { data: factors, error: factorError } = await supabase.auth.mfa.listFactors()
      if (factorError) throw factorError
      const ready = factors.totp?.[0]
      if (ready) { setFactorId(ready.id); setState('code') } else setState('setup')
    } catch {
      setState('error')
    }
  }
  useEffect(() => { check() }, [])

  const startSetup = async () => {
    setBusy(true)
    setError('')
    try {
      // Clear out setups that were started and never finished
      const { data: factors } = await supabase.auth.mfa.listFactors()
      for (const f of factors?.all || []) {
        if (f.status === 'unverified') await supabase.auth.mfa.unenroll({ factorId: f.id })
      }
      const { data, error: enrollError } = await supabase.auth.mfa.enroll({ factorType: 'totp', issuer: 'MeetCaptura', friendlyName: 'Authenticator app' })
      if (enrollError) throw enrollError
      setFactorId(data.id)
      setSetup({ qr: data.totp.qr_code, secret: data.totp.secret })
      setState('scan')
    } catch (err) {
      setError(err.message || 'Could not start setup. Try again.')
    }
    setBusy(false)
  }

  const verify = async (e) => {
    e.preventDefault()
    setBusy(true)
    setError('')
    const { error: verifyError } = await supabase.auth.mfa.challengeAndVerify({ factorId, code: code.trim() })
    if (verifyError) setError('That code didn\'t work. Enter the newest one from your app.')
    else { setSetup(null); setState('open') }
    setCode('')
    setBusy(false)
  }

  if (state === 'open') return children
  if (state === 'loading') return <p style={{ color: 'var(--text-muted)' }}>Loading...</p>

  const codeForm = (
    <form onSubmit={verify} style={{ display: 'flex', gap: 10, marginTop: 16 }}>
      <input className="input" aria-label="6-digit code" inputMode="numeric" autoComplete="one-time-code" maxLength={6} placeholder="6-digit code" autoFocus
        value={code} onChange={e => setCode(e.target.value.replace(/\D/g, ''))} style={{ flex: 1, minWidth: 0, letterSpacing: '0.15em' }} />
      <button className="btn btn-primary" disabled={busy || code.length !== 6}>{busy ? 'Checking...' : 'Continue'}</button>
    </form>
  )
  const text = { color: 'var(--text-muted)', fontSize: '0.9rem', lineHeight: 1.6 }

  return (
    <div className="card" style={{ maxWidth: 460, padding: 28 }}>
      <h2 style={{ fontSize: '1.15rem', fontWeight: 700, marginBottom: 8 }}>
        {state === 'code' ? 'Enter your login code' : state === 'error' ? 'Could not check your login' : 'Turn on two-step login'}
      </h2>
      {state === 'error' && (
        <>
          <p style={text}>Check your connection and try again.</p>
          <button className="btn btn-primary" onClick={check} style={{ marginTop: 16 }}>Try again</button>
        </>
      )}
      {state === 'setup' && (
        <>
          <p style={text}>
            Consent forms hold customers' licenses and health answers, so a password alone can't open them.
            You'll need a free authenticator app on your phone, such as Google Authenticator or the iPhone Passwords app.
          </p>
          <button className="btn btn-primary" onClick={startSetup} disabled={busy} style={{ marginTop: 16 }}>{busy ? 'Starting...' : 'Set it up'}</button>
        </>
      )}
      {state === 'scan' && setup && (
        <>
          <p style={text}>Scan this with your authenticator app, then enter the code it shows.</p>
          <img src={setup.qr} alt="Setup QR code" style={{ width: 190, height: 190, background: '#fff', padding: 10, borderRadius: 10, marginTop: 14 }} />
          <p style={{ ...text, fontSize: '0.8rem', marginTop: 10 }}>
            Can't scan it? Type this key into the app:<br />
            <code style={{ color: 'var(--text)', wordBreak: 'break-all' }}>{setup.secret}</code>
          </p>
          {codeForm}
        </>
      )}
      {state === 'code' && (
        <>
          <p style={text}>Open your authenticator app and enter the 6-digit code for MeetCaptura.</p>
          {codeForm}
          <p style={{ ...text, fontSize: '0.8rem', marginTop: 14 }}>Lost your phone? Email hello@meetcaptura.com.</p>
        </>
      )}
      {error && <p role="alert" style={{ color: 'var(--danger)', fontSize: '0.86rem', marginTop: 12 }}>{error}</p>}
    </div>
  )
}
