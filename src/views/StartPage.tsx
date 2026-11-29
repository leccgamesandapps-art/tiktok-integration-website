import { useEffect, useState, type FormEvent, type ReactNode } from 'react'
import {
  getRecoveryForUser,
  isRecoveryExpired,
  resetPassword,
  startRecovery,
  verifyRecoveryCode,
} from '../admin'
import { Logo } from '../components/Brand'
import { IconArrow, IconBack, IconCheck, IconNote } from '../components/Icons'
import { Modal } from '../components/Modal'
import { actions, go, useHash, useStore } from '../lib'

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
    if (user && !isTikTok && !isRecovery) {
      location.replace('/dashboard#home')
    }
  }, [user, isTikTok, isRecovery])

  let mode: Mode = 'signup'
  if (hash.startsWith('signin')) mode = 'signin'
  else if (hash.startsWith('connect')) mode = 'connect'

  if (user && !isTikTok && !isRecovery) {
    return (
      <div className="page start" style={{ display: 'grid', placeItems: 'center', minHeight: '100vh' }}>
        <p className="muted mono">Opening dashboard…</p>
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
          <RecoveryFlow hash={hash} />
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
  const up = mode === 'signup'

  const submit = (e: FormEvent) => {
    e.preventDefault()
    const next: Record<string, string> = {}
    if (up && name.trim().length < 2) next.name = 'Tell us what to call you.'
    if (!/^\S+@\S+\.\S+$/.test(email)) next.email = 'Enter a valid email address.'
    if (pw.length < (up ? 8 : 1)) next.pw = up ? 'Use at least 8 characters.' : 'Enter your password.'
    setErr(next)
    if (Object.keys(next).length) return
    setBusy(true)
    setTimeout(() => {
      if (up) {
        const r = actions.signUpEmail(name.trim(), email.trim(), pw)
        if (r === 'bad_password') {
          setErr({ pw: 'This email already has an account with a different password.' })
          setBusy(false)
          return
        }
      } else {
        const r = actions.signInEmail(email.trim(), pw)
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
      location.href = '/dashboard#home'
    }, 400)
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
        <a href="#recovery">Recovery</a>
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
    </div>
  )
}

/** start#recovery → recovery#userid → recovery#userid_verify=code */
function RecoveryFlow({ hash }: { hash: string }) {
  const [email, setEmail] = useState('')
  const [err, setErr] = useState('')
  const [codeInput, setCodeInput] = useState('')
  const [newPw, setNewPw] = useState('')
  const [failedOpen, setFailedOpen] = useState(false)
  const [sentHint, setSentHint] = useState('')

  // recovery#<userId>_verify=<code> or recovery#<userId>
  const m = hash.match(/^recovery#?(.+)$/) || hash.match(/^recovery_(.+)$/)
  let userId = ''
  let codeFromHash = ''
  const rest = hash.startsWith('recovery') ? hash.slice('recovery'.length).replace(/^[#_]/, '') : ''
  if (rest.includes('_verify=')) {
    const [uid, code] = rest.split('_verify=')
    userId = uid
    codeFromHash = code || ''
  } else if (rest && rest !== 'recovery') {
    userId = rest
  }

  // Auto: start#recovery only email form when no userId
  useEffect(() => {
    if (hash === 'recovery' || hash === '') return
  }, [hash])

  const submitEmail = (e: FormEvent) => {
    e.preventDefault()
    setErr('')
    if (!/^\S+@\S+\.\S+$/.test(email)) {
      setErr('Enter a valid email.')
      return
    }
    const rec = startRecovery(email)
    if (!rec) {
      setErr('No Keepclip account found for this email on this device.')
      return
    }
    // Simulate email from recovery@keepclip.help — code shown once for device recovery
    setSentHint(
      `Code sent from recovery@keepclip.help (valid 30 min). On this device your code is: ${rec.code}`,
    )
    location.hash = `recovery_${rec.userId}`
  }

  const submitVerify = (e: FormEvent) => {
    e.preventDefault()
    const code = codeFromHash || codeInput
    const result = verifyRecoveryCode(userId, code)
    if (result === 'timeout' || result === 'missing') {
      setFailedOpen(true)
      return
    }
    if (result === 'bad') {
      setErr('Wrong code. Check the email from recovery@keepclip.help.')
      return
    }
    if (newPw.length < 8) {
      setErr('New password must be at least 8 characters.')
      return
    }
    if (!resetPassword(userId, newPw)) {
      setFailedOpen(true)
      return
    }
    alert('Password updated. Log in with your new password.')
    location.href = '/start#signin'
  }

  // Auto-check expired when landing on verify hash
  useEffect(() => {
    if (!userId) return
    const rec = getRecoveryForUser(userId)
    if (rec && isRecoveryExpired(rec)) {
      setFailedOpen(true)
    }
  }, [userId, codeFromHash])

  if (!userId) {
    return (
      <div className="auth-card rise">
        <button type="button" className="back" onClick={() => go('signin')}>
          <IconBack size={16} /> Back
        </button>
        <h1>Account recovery</h1>
        <p className="muted">Enter the email on your Keepclip account. We’ll send a code from recovery@keepclip.help.</p>
        <form onSubmit={submitEmail} noValidate>
          <Field label="Email" error={err}>
            <input
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="you@example.com"
              autoComplete="email"
              autoFocus
            />
          </Field>
          <button className="btn btn-ink btn-block" type="submit">
            Send recovery code
          </button>
        </form>
      </div>
    )
  }

  const rec = getRecoveryForUser(userId)
  const expired = rec ? isRecoveryExpired(rec) : true

  return (
    <div className="auth-card rise">
      <button type="button" className="back" onClick={() => (location.hash = 'recovery')}>
        <IconBack size={16} /> Back
      </button>
      <h1>Verify recovery</h1>
      <p className="muted">
        Enter the 6-digit code from <strong>recovery@keepclip.help</strong>. Codes expire after 30 minutes.
      </p>
      {sentHint && <p className="fine">{sentHint}</p>}
      {rec && !expired && (
        <p className="mono dim">
          Expires {new Date(rec.expiresAt).toLocaleTimeString()} · user {userId.slice(0, 8)}…
        </p>
      )}
      <form onSubmit={submitVerify} noValidate>
        {!codeFromHash && (
          <Field label="Recovery code" error={err}>
            <input
              value={codeInput}
              onChange={(e) => setCodeInput(e.target.value)}
              placeholder="6-digit code"
              inputMode="numeric"
              autoFocus
            />
          </Field>
        )}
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
        <button className="btn btn-ink btn-block" type="submit" disabled={expired}>
          Verify & set password
        </button>
      </form>

      <Modal open={failedOpen} onClose={() => setFailedOpen(false)} title="Recovery failed">
        <p className="muted">The verify code timed out or is no longer valid. Please try again.</p>
        <div className="modal-actions">
          <button
            type="button"
            className="btn btn-ink"
            onClick={() => {
              setFailedOpen(false)
              location.hash = 'recovery'
            }}
          >
            Try again
          </button>
        </div>
      </Modal>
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
