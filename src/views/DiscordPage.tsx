import { useEffect, useState, type FormEvent } from 'react'
import { Logo } from '../components/Brand'
import { toast } from '../components/Toast'
import { useHash, useStore } from '../lib'

/** Server community invite (optional) */
const SERVER_INVITE = 'https://discord.gg/z5Xa3AqWeY'

/** Bot invite — Administrator + slash commands, pre-selected to Keepclip server */
const BOT_INVITE =
  'https://discord.com/api/oauth2/authorize?client_id=1580239810570748028&permissions=8&scope=bot%20applications.commands&guild_id=1579496280995012728'

type LinkState = {
  linked: boolean
  discordUserId?: string | null
  discordUsername?: string | null
  linkedAt?: string | null
}

export function DiscordPage() {
  const { user } = useStore()
  const hash = useHash() || 'connect'
  const [code, setCode] = useState('')
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState('')
  const [status, setStatus] = useState<LinkState | null>(null)

  useEffect(() => {
    if (!location.hash) location.hash = 'connect'
  }, [])

  useEffect(() => {
    if (!user) return
    let cancelled = false
    fetch(`/api/discord?action=status&keepclipUserId=${encodeURIComponent(user.id)}`)
      .then((r) => r.json())
      .then((j) => {
        if (!cancelled && j?.ok) {
          setStatus({
            linked: !!j.linked,
            discordUserId: j.discordUserId,
            discordUsername: j.discordUsername,
            linkedAt: j.linkedAt,
          })
        }
      })
      .catch(() => {})
    return () => {
      cancelled = true
    }
  }, [user?.id])

  const submit = async (e: FormEvent) => {
    e.preventDefault()
    if (!user) {
      location.href = '/start#signin'
      return
    }
    setBusy(true)
    setErr('')
    try {
      const res = await fetch('/api/discord?action=claim', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          code: code.trim(),
          keepclipUserId: user.id,
          keepclipEmail: user.email,
          keepclipDisplayName: user.displayName,
        }),
      })
      const data = await res.json()
      if (!res.ok || !data.ok) {
        setErr(data.error || 'Could not connect')
        setBusy(false)
        return
      }
      setStatus({
        linked: true,
        discordUserId: data.discordUserId,
        discordUsername: data.discordUsername,
        linkedAt: data.linkedAt,
      })
      toast('Discord connected')
      setCode('')
    } catch {
      setErr('Network error — try again')
    }
    setBusy(false)
  }

  if (!user) {
    return (
      <div className="page" style={{ maxWidth: 480, margin: '40px auto', padding: 20 }}>
        <Logo href="/" />
        <h1 className="view-title" style={{ marginTop: 24 }}>
          Connect Discord
        </h1>
        <p className="muted">Log in to Keepclip first, then enter the code from Discord.</p>
        <a className="btn btn-ink" href="/start#signin" style={{ marginTop: 16 }}>
          Sign in
        </a>
      </div>
    )
  }

  return (
    <div className="page" style={{ maxWidth: 520, margin: '0 auto', padding: '28px 18px 64px' }}>
      <div className="grain" aria-hidden />
      <Logo href="/dashboard#home" />
      <p className="kicker" style={{ marginTop: 28 }}>
        Discord
      </p>
      <h1 className="view-title">Connect to Discord</h1>

      {status?.linked ? (
        <div className="panel" style={{ marginTop: 20 }}>
          <span className="badge">Connected</span>
          <p style={{ marginTop: 12 }}>
            Linked to{' '}
            <strong className="mono">
              {status.discordUsername ? `@${status.discordUsername}` : status.discordUserId}
            </strong>
          </p>
          {status.linkedAt && (
            <p className="muted fine">Since {new Date(status.linkedAt).toLocaleString()}</p>
          )}
          <div className="actions" style={{ marginTop: 16 }}>
            <a className="btn btn-ink" href="/dashboard#settings">
              Back to Settings
            </a>
            <a className="btn btn-ghost" href={SERVER_INVITE} target="_blank" rel="noopener noreferrer">
              Open Discord server
            </a>
          </div>
        </div>
      ) : (
        <>
          <div className="panel" style={{ marginTop: 20 }}>
            <h2 style={{ fontSize: '1.05rem' }}>How to connect</h2>
            <ol className="muted" style={{ margin: '12px 0 0', paddingLeft: 18, lineHeight: 1.55 }}>
              <li>
                Add the Keepclip bot to your server (Administrator)
              </li>
              <li>
                In any channel, run <code className="mono">/keepclip connect</code>
              </li>
              <li>Copy the 8-character code the bot sends you (ephemeral)</li>
              <li>Paste it below within 15 minutes</li>
            </ol>
            <a
              className="btn btn-ink btn-block"
              href={BOT_INVITE}
              target="_blank"
              rel="noopener noreferrer"
              style={{ marginTop: 16 }}
            >
              Invite bot (Administrator)
            </a>
            <a
              className="btn btn-ghost btn-block"
              href={SERVER_INVITE}
              target="_blank"
              rel="noopener noreferrer"
              style={{ marginTop: 8 }}
            >
              Open community server
            </a>
          </div>

          <form className="panel" style={{ marginTop: 14 }} onSubmit={submit}>
            <h2 style={{ fontSize: '1.05rem' }}>Enter code</h2>
            <label className="field" style={{ marginTop: 12 }}>
              <span>Code from /keepclip connect</span>
              <input
                className="mono"
                value={code}
                onChange={(e) => setCode(e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 8))}
                placeholder="ABCD1234"
                autoComplete="one-time-code"
                style={{ letterSpacing: '0.16em', fontSize: '1.2rem' }}
                maxLength={8}
              />
            </label>
            {err && <p className="field-error">{err}</p>}
            <button type="submit" className="btn btn-ink btn-block" disabled={busy || code.length < 6}>
              {busy ? 'Connecting…' : 'Connect Discord'}
            </button>
          </form>

          <p className="muted fine" style={{ marginTop: 16 }}>
            Already linked? Run <code className="mono">/keepclip verify</code> in Discord.
          </p>
        </>
      )}

      <a className="back" href="/dashboard#settings" style={{ marginTop: 24 }}>
        ← Settings
      </a>
      <span className="dim fine" style={{ display: 'block', marginTop: 8 }}>
        Route: /discord#{hash}
      </span>
    </div>
  )
}
