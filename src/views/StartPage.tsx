import { useEffect, useState, type FormEvent, type ReactNode } from 'react'
import {
  resetPasswordByEmail,
  verifyAuthCode,
  verifyTotpForEmail,
} from '../admin'
import { Logo } from '../components/Brand'
import { IconArrow, IconBack, IconCheck, IconNote } from '../components/Icons'
import { Modal } from '../components/Modal'
import { actions, go, useHash, useStore } from '../lib'
import { consumeNextPath } from '../sessionNext'

type Mode = 'signup' | 'signin' | 'connect'

export function StartPage() {
  const hash = useHash()
  const { user } = useStore()

  const isRecovery = hash === 'recovery' || hash.startsWith('recovery')
  const isSandbox = hash === 'connect_TiktokSandbox'
  const isTikTok =
    hash === 'signup_usingTiktok' ||
    hash === 'signin_usingTiktok' ||
    hash === 'connect_TiktokSandbox'

  useEffect(() => {
    if (!user || isTikTok || isRecovery) return
    if (sessionStorage.getItem('kc.redirecting') === '1') return
    sessionStorage.setItem('kc.redirecting', '1')
    const t = setTimeout(() => {
      try {
        sessionStorage.removeItem('kc.redirecting')
      } catch {}
      location.replace(consumeNextPath('/dashboard#home'))
    }, 50)
    return () => clearTimeout(t)
  }, [user, isTikTok, isRecovery])

  let mode: Mode = 'signup'
  if (hash.startsWith('signin')) mode = 'signin'
  else if (hash.startsWith('connect')) mode = 'connect'

  if (user && !isTikTok && !isRecovery) {
    return (
      <div className="page start" style={{ display: 'grid', placeItems: 'center', minHeight: '100vh' }}>
        <p className="muted mono">Opening your cloud…</p>
      </div>
    )
  }

  return (
    <div className="page start">
      <div className="grain" aria-hidden />
      <aside className="start-side">
        <Logo />
        <blockquote>
          “The recipe video I’d watched forty times vanished overnight. My saved copy didn’t.”
          <cite className="mono">— early Keepclip tester, Oct 2026</cite>
        </blockquote>
        <ul className="start-points">
          <li>
            <IconCheck size={16} /> Saved videos live in your cloud library
          </li>
          <li>
            <IconCheck size={16} /> Caption, creator and dates kept with every clip
          </li>
          <li>
            <IconCheck size={16} /> Watch and download even after TikTok removes it
          </li>
        </ul>
      </aside>

      <main className="start-main">
        {isRecovery ? (
          <RecoveryFlow />
        ) : isTikTok ? (
          <TikTokConsent mode={mode} sandbox={isSandbox} />
        ) : (
          <EmailForm key={mode === 'signin' ? 'signin' : 'signup'} mode={mode === 'signin' ? 'signin' : 'signup'} />
        )}
      </main>
    </div>
  )
}

function EmailForm({ mode }: { mode: 'signup' | 'signin' }) {
  const [name, setName] = useState('')
  const [email, setEmail] = useState('')
  const [pw, setPw] = useState('')
  const [err, setErr] = useState<Record<string, string>>({})
  const [busy, setBusy] = useState(false)
  const [authReveal, setAuthReveal] = useState<string | null>(null)
  const up = mode === 'signup'

  const submit = async (e: FormEvent) => {
    e.preventDefault()
    const next: Record<string, string> = {}
    if (up && name.trim().length < 2) next.name = 'Tell us what to call you.'
    if (!/^\S+@\S+\.\S+$/.test(email)) next.email = 'Enter a valid email address.'
    if (pw.length < (up ? 8 : 1)) next.pw = up ? 'Use at least 8 characters.' : 'Enter your password.'
    setErr(next)
    if (Object.keys(next).length) return
    setBusy(true)
    try {
      if (up) {
        const r = await actions.signUpEmail(name.trim(), email.trim(), pw)
        if (r === 'bad_password') {
          setErr({ pw: 'This email already has an account with a different password.' })
          setBusy(false)
          return
        }
        if (typeof r === 'object' && r.ok && r.authCode) {
          setAuthReveal(r.authCode)
          setBusy(false)
          return
        }
      } else {
        const r = await actions.signInEmail(email.trim(), pw)
        if (r === 'not_found') {
          setErr({ email: 'No account for this email. Sign up first.' })
          setBusy(false)
          return
        }
        if (r === 'bad_password') {
          setErr({ pw: 'Wrong password.' })
          setBusy(false)
          return
        }
      }
      location.href = consumeNextPath('/dashboard#home')
    } catch {
      setErr({ pw: 'Something went wrong. Try again.' })
      setBusy(false)
    }
  }

  return (
    <div className="auth-card rise">
      <div className="tabs" role="tablist">
        <a role="tab" aria-selected={up} className={up ? 'on' : ''} href="#signup">
          Sign up
        </a>
        <a role="tab" aria-selected={!up} className={!up ? 'on' : ''} href="#signin">
          Log in
        </a>
      </div>
      <h1>{up ? 'Start your archive' : 'Welcome back'}</h1>
      <p className="muted">
        {up ? 'Create a Keepclip account. You can connect TikTok afterwards.' : 'Log in to open your saved library.'}
      </p>

      <a className="btn btn-tiktok btn-block" href={up ? '#signup_usingTiktok' : '#signin_usingTiktok'}>
        <IconNote /> {up ? 'Sign up with TikTok' : 'Log in with TikTok'}
      </a>
      <div className="or">
        <span>or with email</span>
      </div>

      <form onSubmit={submit} noValidate>
        {up && (
          <Field label="Your name" error={err.name}>
            <input
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Priya Castellanos"
              autoComplete="name"
            />
          </Field>
        )}
        <Field label="Email" error={err.email}>
          <input
            type="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="you@example.com"
            autoComplete="email"
          />
        </Field>
        <Field label="Password" error={err.pw}>
          <input
            type="password"
            value={pw}
            onChange={(e) => setPw(e.target.value)}
            placeholder={up ? 'At least 8 characters' : '••••••••'}
            autoComplete={up ? 'new-password' : 'current-password'}
          />
        </Field>
        <button className="btn btn-ink btn-block" disabled={busy}>
          {busy ? <span className="spinner" /> : up ? 'Create account' : 'Log in'}
        </button>
      </form>
      <p className="fine center">
        <a href="#recovery">Forgot password / Recovery</a>
        {' · '}
        {up ? (
          <>
            Have an account? <a href="#signin">Log in</a>
          </>
        ) : (
          <>
            New here? <a href="#signup">Create an account</a>
          </>
        )}
      </p>

      <Modal open={!!authReveal} onClose={() => {}} title="Save your backup Authorization code">
        <p className="muted">
          Write this down or store it in a password manager. You can also connect Google Authenticator later in Settings →
          2FA.
        </p>
        <p className="mono" style={{ fontSize: '1.4rem', letterSpacing: '0.12em', textAlign: 'center' }}>
          {authReveal}
        </p>
        <div className="modal-actions">
          <button
            type="button"
            className="btn btn-ink"
            onClick={() => {
              setAuthReveal(null)
              location.href = consumeNextPath('/dashboard#home')
            }}
          >
            I saved it — continue
          </button>
        </div>
      </Modal>
    </div>
  )
}

function RecoveryFlow() {
  const [method, setMethod] = useState<'totp' | 'backup' | 'email'>('totp')
  const [email, setEmail] = useState('')
  const [code, setCode] = useState('')
  const [newPw, setNewPw] = useState('')
  const [err, setErr] = useState('')
  const [done, setDone] = useState(false)
  const [busy, setBusy] = useState(false)

  const submit = async (e: FormEvent) => {
    e.preventDefault()
    setErr('')
    if (!/^\S+@\S+\.\S+$/.test(email)) {
      setErr('Enter the email on your account.')
      return
    }
    if (newPw.length < 8) {
      setErr('New password must be at least 8 characters.')
      return
    }
    setBusy(true)

    if (method === 'totp') {
      const v = await verifyTotpForEmail(email, code)
      if (v === 'not_found') {
        setBusy(false)
        setErr('No account for this email on this device.')
        return
      }
      if (v === 'not_enabled') {
        setBusy(false)
        setErr('Authenticator is not connected. Use backup code, or connect 2FA in Settings after login.')
        return
      }
      if (v === 'bad_code') {
        setBusy(false)
        setErr('Wrong or expired authenticator code. Wait for a new 6-digit code.')
        return
      }
    } else if (method === 'backup') {
      const v = verifyAuthCode(email, code)
      if (v === 'not_found') {
        setBusy(false)
        setErr('No account for this email on this device.')
        return
      }
      if (v === 'no_code') {
        setBusy(false)
        setErr('No backup code on this account.')
        return
      }
      if (v === 'bad_code') {
        setBusy(false)
        setErr('Wrong backup Authorization code.')
        return
      }
    } else {
      setBusy(false)
      setErr('Email recovery is unavailable.')
      return
    }

    const ok = await resetPasswordByEmail(email, newPw)
    setBusy(false)
    if (!ok) {
      setErr('Could not update password.')
      return
    }
    setDone(true)
  }

  return (
    <div className="auth-card rise">
      <button type="button" className="back" onClick={() => go('signin')}>
        <IconBack size={16} /> Back
      </button>
      <h1>Account recovery</h1>
      <p className="muted">Use authenticator (time-based) or your backup code.</p>

      <div className="seg" role="group" style={{ marginBottom: 16, flexWrap: 'wrap' }}>
        <button type="button" className={method === 'totp' ? 'on' : ''} onClick={() => setMethod('totp')}>
          Authenticator
        </button>
        <button type="button" className={method === 'backup' ? 'on' : ''} onClick={() => setMethod('backup')}>
          Backup code
        </button>
        <button type="button" className={method === 'email' ? 'on' : ''} onClick={() => setMethod('email')}>
          Email code
        </button>
      </div>

      {method === 'email' && (
        <div className="panel" style={{ marginBottom: 12 }}>
          <span className="badge badge-warn">Unavailable</span>
          <p className="muted" style={{ marginTop: 8 }}>
            Email codes are closed until real mail is connected before release.
          </p>
          <button type="button" className="btn btn-ink btn-block" disabled>
            Send email code — unavailable
          </button>
        </div>
      )}

      {method !== 'email' && !done && (
        <form onSubmit={submit} noValidate>
          <Field label="Email">
            <input
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="you@example.com"
              autoComplete="email"
              autoFocus
            />
          </Field>
          <Field label={method === 'totp' ? 'Authenticator code (6 digits)' : 'Backup Authorization code'}>
            <input
              value={code}
              onChange={(e) =>
                setCode(method === 'totp' ? e.target.value.replace(/\D/g, '').slice(0, 6) : e.target.value.toUpperCase())
              }
              placeholder={method === 'totp' ? '000000' : '8-character code'}
              inputMode={method === 'totp' ? 'numeric' : 'text'}
              autoComplete="one-time-code"
              className="mono"
            />
          </Field>
          <Field label="New password">
            <input
              type="password"
              value={newPw}
              onChange={(e) => setNewPw(e.target.value)}
              placeholder="At least 8 characters"
              autoComplete="new-password"
            />
          </Field>
          {err && <p className="field-error">{err}</p>}
          <button className="btn btn-ink btn-block" type="submit" disabled={busy}>
            {busy ? 'Verifying…' : 'Verify & set password'}
          </button>
        </form>
      )}

      {done && (
        <div className="empty">
          <p>Password updated. You can log in now.</p>
          <a className="btn btn-ink" href="#signin">
            Log in
          </a>
        </div>
      )}
    </div>
  )
}

function Field({ label, error, children }: { label: string; error?: string; children: ReactNode }) {
  return (
    <label className={`field ${error ? 'has-error' : ''}`}>
      <span>{label}</span>
      {children}
      {error && <em className="field-error">{error}</em>}
    </label>
  )
}

function TikTokConsent({ mode, sandbox }: { mode: Mode; sandbox?: boolean }) {
  const [busy, setBusy] = useState(false)

  const title =
    mode === 'signup'
      ? 'Sign up with TikTok'
      : mode === 'signin'
        ? 'Log in with TikTok'
        : 'Connect TikTok (Sandbox)'

  const authorize = () => {
    setBusy(true)
    if (sandbox) {
      location.href = `/api/auth/tiktok?mode=connect&sandbox=1`
    } else {
      location.href = `/api/auth/tiktok?mode=${mode}`
    }
  }

  return (
    <div className="auth-card consent rise">
      <button className="back" onClick={() => go(mode === 'connect' ? 'signin' : mode)}>
        <IconBack size={16} /> Back
      </button>
      <div className="consent-head">
        <span className="consent-ico">
          <IconNote size={26} />
        </span>
        <span className="consent-link" aria-hidden>
          ⇄
        </span>
        <span className="logo-mark big">K</span>
      </div>
      <h1>{title}</h1>
      {sandbox ? (
        <p className="muted">
          Sandbox Login Kit — your TikTok account must be added as a <strong>Sandbox target test user</strong> in the
          TikTok Developer Portal.
        </p>
      ) : (
        <p className="muted">You’ll be sent to TikTok to approve access, then brought straight back to your dashboard.</p>
      )}
      <div className="perm">
        <p className="mono">Keepclip will be able to read</p>
        <ul>
          <li>
            <IconCheck size={16} /> Your profile picture, display name and username
          </li>
          <li>
            <IconCheck size={16} /> Your profile description
          </li>
          <li>
            <IconCheck size={16} /> Public details of videos you choose to save
          </li>
        </ul>
        <p className="mono dim">Keepclip never posts, comments or follows on your behalf.</p>
      </div>
      <button className="btn btn-tiktok btn-block" onClick={authorize} disabled={busy}>
        {busy ? (
          <>
            <span className="spinner" /> Waiting for TikTok…
          </>
        ) : (
          <>
            Continue to TikTok <IconArrow size={16} />
          </>
        )}
      </button>
      <p className="fine center">
        {mode === 'signup' ? (
          <>
            Prefer email? <a href="#signup">Sign up with email</a>
          </>
        ) : mode === 'signin' ? (
          <>
            Prefer email? <a href="#signin">Log in with email</a>
          </>
        ) : (
          <a href="#signin">Back to log in</a>
        )}
      </p>
    </div>
  )
}
