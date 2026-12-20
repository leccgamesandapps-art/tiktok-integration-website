import { useEffect, useMemo, useState } from 'react'
import { Logo } from '../components/Brand'
import { CloudBadge, CloudSwitchNav } from '../components/CloudBadge'
import { ensureCloudIdentity, type CloudUser } from '../cloudIds'
import { VERSION_LABEL } from '../version'

/** Read Keepclip session written by the main app store. */
function readSessionUser(): { userId: string; displayName: string; email?: string } | null {
  try {
    const keys = ['kc_user', 'keepclip_user', 'kc:user', 'keepclip:session']
    for (const k of keys) {
      const raw = localStorage.getItem(k)
      if (!raw) continue
      const u = JSON.parse(raw)
      const userId = String(u.id || u.userId || '').trim()
      if (!userId) continue
      return {
        userId,
        displayName: String(u.displayName || u.email || 'You'),
        email: u.email ? String(u.email) : undefined,
      }
    }
    // lib store often mirrors under a compound key
    for (let i = 0; i < localStorage.length; i++) {
      const key = localStorage.key(i) || ''
      if (!/user|session|keepclip|kc/i.test(key)) continue
      try {
        const u = JSON.parse(localStorage.getItem(key) || '{}')
        if (u && (u.id || u.userId) && (u.email || u.displayName)) {
          return {
            userId: String(u.id || u.userId),
            displayName: String(u.displayName || u.email),
            email: u.email ? String(u.email) : undefined,
          }
        }
      } catch {
        /* next */
      }
    }
  } catch {
    /* ignore */
  }
  return null
}

export function YtDashboardPage() {
  const session = useMemo(() => readSessionUser(), [])
  const [tab, setTab] = useState<'home' | 'youtube' | 'friends' | 'share'>('home')
  const [ytUrl, setYtUrl] = useState('')
  const [msg, setMsg] = useState('')
  const [log, setLog] = useState<string[]>([])
  const [your2, setYour2] = useState('')
  const [cloud, setCloud] = useState<CloudUser | null>(null)
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    if (!session) return
    void loadCloud()
  }, [session?.userId])

  async function loadCloud() {
    if (!session) return
    setBusy(true)
    const u = await ensureCloudIdentity({
      userId: session.userId,
      displayName: session.displayName,
      email: session.email,
    })
    setCloud(u)
    setBusy(false)
  }

  const sharePreview = useMemo(() => {
    if (!your2.trim()) return ''
    return '/keepclip yt_share your2code:' + your2
  }, [your2])

  if (!session) {
    return (
      <div className="page dash yt-dash official">
        <div className="grain" aria-hidden />
        <header className="yt-top">
          <Logo href="/" />
          <div>
            <p className="kicker">Second Cloud · Server 2</p>
            <h1 className="yt-title">YouTube &amp; Friends</h1>
          </div>
        </header>
        <div className="yt-body">
          <CloudSwitchNav active={2} />
          <div className="official-empty">
            <h2>Sign in to open Second Cloud</h2>
            <p className="muted">
              Second Cloud is part of your Keepclip account — YouTube queues, friends chat, and Your2Code. No demo
              users. Log in to continue.
            </p>
            <div className="hero-actions">
              <a className="btn btn-accent" href="/start#signin">
                Log in
              </a>
              <a className="btn btn-ghost" href="/start#signup">
                Create account
              </a>
              <a className="btn btn-ghost" href="/dashboard">
                Main Cloud
              </a>
            </div>
            <p className="fine dim">{VERSION_LABEL}</p>
          </div>
        </div>
      </div>
    )
  }

  return (
    <div className="page dash yt-dash official">
      <div className="grain" aria-hidden />
      <header className="yt-top">
        <Logo href="/" />
        <div>
          <p className="kicker">Second Cloud · Server 2</p>
          <h1 className="yt-title">YouTube &amp; Friends</h1>
          <p className="fine dim">{VERSION_LABEL}</p>
        </div>
        <nav className="yt-top-nav">
          <a className="btn btn-sm btn-ghost" href="/dashboard#home">
            Main Cloud
          </a>
          <a className="btn btn-sm btn-ghost" href="/start">
            Account
          </a>
        </nav>
      </header>

      <div className="yt-body">
        <CloudSwitchNav active={2} />
        <CloudBadge server={2} cloudId={cloud?.cloudId_s2} userId={session.userId} />

        <p className="session-line fine">
          Signed in as <strong>{session.displayName}</strong>
        </p>

        <div className="seg yt-seg">
          <button type="button" className={tab === 'home' ? 'on' : ''} onClick={() => setTab('home')}>
            Overview
          </button>
          <button type="button" className={tab === 'youtube' ? 'on' : ''} onClick={() => setTab('youtube')}>
            YouTube
          </button>
          <button type="button" className={tab === 'friends' ? 'on' : ''} onClick={() => setTab('friends')}>
            Friends
          </button>
          <button type="button" className={tab === 'share' ? 'on' : ''} onClick={() => setTab('share')}>
            Your2Code
          </button>
        </div>

        <main className="yt-main">
          {tab === 'home' && (
            <section className="view">
              <h2 className="view-title" style={{ fontSize: '1.35rem', maxWidth: 'none' }}>
                Second Cloud
              </h2>
              <p className="muted">
                Separated from Main Cloud. TikTok / Instagram / Threads stay on{' '}
                <a href="/dashboard">Server 1</a>. Here: YouTube queues, friends chat, and Your2Code for{' '}
                <code className="mono">/keepclip yt_share</code>.
              </p>
              <button type="button" className="btn btn-ink" disabled={busy} onClick={() => void loadCloud()}>
                {busy ? 'Refreshing…' : 'Refresh cloud ID'}
              </button>
              <p className="fine mono dim" style={{ marginTop: 12 }}>
                Main Cloud ref: {cloud?.cloudId_s1 || '…'}
              </p>
            </section>
          )}

          {tab === 'youtube' && (
            <section className="view">
              <p className="muted">Queue a public YouTube link for your Second Cloud.</p>
              <form
                className="linkbar"
                onSubmit={(e) => {
                  e.preventDefault()
                  if (!ytUrl.trim()) return
                  setLog((L) => [`YT · ${ytUrl.trim()}`, ...L].slice(0, 30))
                  setYtUrl('')
                }}
              >
                <input
                  value={ytUrl}
                  onChange={(e) => setYtUrl(e.target.value)}
                  placeholder="https://www.youtube.com/watch?v=…"
                  inputMode="url"
                />
                <button type="submit" className="btn btn-accent">
                  Queue
                </button>
              </form>
              <ul className="fine log-list">
                {log
                  .filter((l) => l.startsWith('YT'))
                  .map((line, i) => (
                    <li key={i}>{line}</li>
                  ))}
              </ul>
            </section>
          )}

          {tab === 'friends' && (
            <section className="view">
              <p className="muted">Messages stay in your Second Cloud session on this device until server sync ships.</p>
              <textarea
                value={msg}
                onChange={(e) => setMsg(e.target.value)}
                rows={3}
                className="yt-textarea"
                placeholder="Write a message…"
              />
              <button
                type="button"
                className="btn btn-accent"
                style={{ marginTop: 8 }}
                onClick={() => {
                  if (!msg.trim()) return
                  setLog((L) => [`${session.displayName}: ${msg.trim()}`, ...L].slice(0, 40))
                  setMsg('')
                }}
              >
                Send
              </button>
              <div style={{ marginTop: 16 }}>
                {log
                  .filter((l) => !l.startsWith('YT'))
                  .map((line, i) => (
                    <p key={i} className="fine">
                      {line}
                    </p>
                  ))}
              </div>
            </section>
          )}

          {tab === 'share' && (
            <section className="view">
              <p className="muted">
                Your2Code for Server 2 · path <code className="mono">/share/kc-yt/&lt;code&gt;</code>
              </p>
              <label className="fine">
                Your2Code
                <input
                  value={your2}
                  onChange={(e) =>
                    setYour2(e.target.value.toLowerCase().replace(/[^a-z0-9_-]/g, '').slice(0, 32))
                  }
                  placeholder="e.g. cast24"
                  className="yt-input"
                />
              </label>
              <p className="fine dim mono">{sharePreview || 'Enter a code to preview Discord usage'}</p>
            </section>
          )}
        </main>
      </div>
    </div>
  )
}
