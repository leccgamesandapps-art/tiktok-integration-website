import { useEffect, useState, type FormEvent } from 'react'

/** V1 is private while V2 (Android) ships. Password only for owner + Grok. */
const GATE_KEY = 'keepclip.v1.private.ok'
const GATE_PASS = 'KeepclipV1-Private-2026'

export function PrivateGate({ children }: { children: React.ReactNode }) {
  const [ok, setOk] = useState(false)
  const [ready, setReady] = useState(false)
  const [pass, setPass] = useState('')
  const [err, setErr] = useState('')

  useEffect(() => {
    try {
      if (sessionStorage.getItem(GATE_KEY) === '1') setOk(true)
    } catch {
      /* ignore */
    }
    setReady(true)
  }, [])

  if (!ready) {
    return (
      <div style={wrap}>
        <p style={{ color: '#8a8173' }}>Loading…</p>
      </div>
    )
  }

  if (ok) return <>{children}</>

  const submit = (e: FormEvent) => {
    e.preventDefault()
    if (pass === GATE_PASS) {
      try {
        sessionStorage.setItem(GATE_KEY, '1')
      } catch {
        /* ignore */
      }
      setOk(true)
      setErr('')
      return
    }
    setErr('Wrong access code. V1 is private.')
  }

  return (
    <div style={wrap}>
      <div style={card}>
        <div style={mark}>K</div>
        <p style={kicker}>Keepclip V1</p>
        <h1 style={title}>Private</h1>
        <p style={body}>
          This web app (V1) is closed to the public while we ship <strong>Keepclip V2</strong> as a native Android
          app.
        </p>
        <p style={{ ...body, marginTop: 8 }}>
          Public site: <a href="https://official-keepclip.vercel.app" style={link}>official-keepclip.vercel.app</a>
        </p>
        <form onSubmit={submit} style={{ marginTop: 24, display: 'grid', gap: 10 }}>
          <label style={{ display: 'grid', gap: 6, textAlign: 'left' }}>
            <span style={{ fontSize: 13, fontWeight: 600 }}>Access code</span>
            <input
              type="password"
              value={pass}
              onChange={(e) => setPass(e.target.value)}
              placeholder="••••••••"
              autoComplete="current-password"
              style={input}
            />
          </label>
          {err && <p style={{ color: '#b9461f', margin: 0, fontSize: 14 }}>{err}</p>}
          <button type="submit" style={btn}>
            Enter V1
          </button>
        </form>
      </div>
    </div>
  )
}

const wrap: React.CSSProperties = {
  minHeight: '100vh',
  display: 'grid',
  placeItems: 'center',
  padding: 24,
  background: '#f2ebdd',
  fontFamily: "'Instrument Sans', system-ui, sans-serif",
  color: '#1d1a16',
}
const card: React.CSSProperties = {
  width: 'min(420px, 100%)',
  background: '#fbf7ee',
  border: '1px solid #d6cab2',
  borderRadius: 20,
  padding: '32px 28px',
  textAlign: 'center',
  boxShadow: '0 18px 40px -22px rgba(29,26,22,.35)',
}
const mark: React.CSSProperties = {
  width: 48,
  height: 48,
  borderRadius: 12,
  background: '#1d1a16',
  color: '#f2ebdd',
  display: 'grid',
  placeItems: 'center',
  fontFamily: "'Fraunces', Georgia, serif",
  fontWeight: 800,
  fontSize: 24,
  margin: '0 auto 16px',
}
const kicker: React.CSSProperties = {
  fontFamily: "'IBM Plex Mono', monospace",
  fontSize: 12,
  letterSpacing: '0.14em',
  textTransform: 'uppercase',
  color: '#a8361a',
  margin: 0,
}
const title: React.CSSProperties = {
  fontFamily: "'Fraunces', Georgia, serif",
  fontSize: 36,
  margin: '8px 0 12px',
  letterSpacing: '-0.03em',
}
const body: React.CSSProperties = { margin: 0, color: '#4a443b', lineHeight: 1.5, fontSize: 15 }
const link: React.CSSProperties = { color: '#a8361a' }
const input: React.CSSProperties = {
  padding: '12px 14px',
  borderRadius: 10,
  border: '1.5px solid #d6cab2',
  background: '#fff',
  fontSize: 16,
}
const btn: React.CSSProperties = {
  padding: '12px 18px',
  borderRadius: 999,
  border: 0,
  background: '#1d1a16',
  color: '#faf6ef',
  fontWeight: 650,
  fontSize: 15,
  cursor: 'pointer',
}
