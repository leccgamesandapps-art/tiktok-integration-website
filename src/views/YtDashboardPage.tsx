import { useEffect, useMemo, useState } from 'react'
import { Logo } from '../components/Brand'
import { CloudBadge, CloudSwitchNav } from '../components/CloudBadge'
import { useStore } from '../lib'
import { VERSION_LABEL } from '../version'

/**
 * Cloud 2 — same account session as Cloud 1 (lib.ts vault: keepclip.cloud.v3).
 */
export function YtDashboardPage() {
  const { user } = useStore()
  const [tab, setTab] = useState<'home' | 'youtube' | 'friends' | 'share' | 'settings'>('home')
  const [ytUrl, setYtUrl] = useState('')
  const [msg, setMsg] = useState('')
  const [log, setLog] = useState<string[]>([])
  const [your2, setYour2] = useState('')
  const [ready, setReady] = useState(false)

  useEffect(() => {
    const t = setTimeout(() => setReady(true), 200)
    return () => clearTimeout(t)
  }, [])

  useEffect(() => {
    if (!ready) return
    if (user) return
    if (sessionStorage.getItem('kc.redirecting') === '1') return
    sessionStorage.setItem('kc.redirecting', '1')
    const t = setTimeout(() => {
      try {
        sessionStorage.removeItem('kc.redirecting')
      } catch {}
      if (!useStore().user) location.replace('/start#signin')
    }, 400)
    return () => clearTimeout(t)
  }, [ready, user])

  const sharePreview = useMemo(() => {
    if (!your2.trim()) return ''
    return '/keepclip yt_share your2code:' + your2
  }, [your2])

  if (!ready || !user) {
    return (
      <div className="page dash yt-dash official">
        <div className="grain" aria-hidden />
        <div
          className="yt-body"
          style={{ paddingTop: 48, display: 'grid', placeItems: 'center', minHeight: '60vh' }}
        >
          <p className="muted mono">Checking account…</p>
        </div>
      </div>
    )
  }

  const name = user.displayName || user.email || 'You'

  return (
    <div className="page dash yt-dash official">
      <div className="grain" aria-hidden />
      <header className="yt-top">
        <Logo href="/" />
        <div>
          <p className="kicker">Cloud 2 · Second</p>
          <h1 className="yt-title">YouTube & Friends</h1>
          <p className="fine dim">{VERSION_LABEL}</p>
        </div>
        <nav className="yt-top-nav">
          <a className="btn btn-sm btn-ink" href="/dashboard#home">
            Cloud 1
          </a>
          <a className="btn btn-sm btn-ghost" href="/dashboard#settings">
            Settings
          </a>
        </nav>
      </header>

      <div className="yt-body">
        <CloudSwitchNav active={2} />
        <CloudBadge server={2} accountName={name} />

        <p className="session-line fine">
          Signed in as <strong>{name}</strong>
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
          <button type="button" className={tab === 'settings' ? 'on' : ''} onClick={() => setTab('settings')}>
            Settings
          </button>
        </div>

        <main className="yt-main">
          {tab === 'home' && (
            <section className="view">
              <h2 className="view-title" style={{ fontSize: '1.35rem', maxWidth: 'none' }}>
                {name} · Cloud 2
              </h2>
              <p className="muted">
                Same Keepclip account as Cloud 1. TikTok / Instagram / Threads stay on{' '}
                <a href="/dashboard">Cloud 1</a>. Discord: <code className="mono">/keepclip yt_share</code>.
              </p>
            </section>
          )}

          {tab === 'youtube' && (
            <section className="view">
              <p className="muted">Queue a public YouTube link for Cloud 2.</p>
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
              <p className="muted">Friends chat for Cloud 2 (device session until server sync).</p>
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
                  setLog((L) => [`${name}: ${msg.trim()}`, ...L].slice(0, 40))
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
                Your2Code · <code className="mono">/share/kc-yt/<code></code>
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

          {tab === 'settings' && (
            <section className="view">
              <h2 className="view-title" style={{ fontSize: '1.35rem', maxWidth: 'none' }}>
                Cloud 2 settings
              </h2>
              <p className="muted">
                Account name: <strong>{name}</strong>. Keepclip ID stays private. Same login as Cloud 1.
              </p>
              <div className="panel" style={{ padding: 16, marginTop: 12 }}>
                <p className="fine">
                  <strong>{name} · Cloud 1</strong> — Main (clips)
                </p>
                <p className="fine">
                  <strong>{name} · Cloud 2</strong> — Second (this page)
                </p>
                <a className="btn btn-ink" style={{ marginTop: 14 }} href="/dashboard#settings">
                  Cloud 1 settings
                </a>
                <a className="btn btn-ghost" style={{ marginTop: 8, marginLeft: 8 }} href="/dashboard#home">
                  Open Cloud 1
                </a>
              </div>
            </section>
          )}
        </main>
      </div>
    </div>
  )
}
