import { useEffect, useMemo, useState } from 'react'
import { Logo } from '../components/Brand'
import { CloudBadge, CloudSwitchNav } from '../components/CloudBadge'
import { ensureCloudIdentity, type CloudUser } from '../cloudIds'
import { VERSION_LABEL } from '../version'

/**
 * Server 2 — Second Cloud (YouTube + friends + Your2Code).
 * Prefer real Keepclip session (localStorage); fall back to two-user isolation test.
 */
function readSessionUser(): { userId: string; displayName: string; email?: string } | null {
  try {
    const raw = localStorage.getItem('kc_user') || localStorage.getItem('keepclip_user')
    if (!raw) return null
    const u = JSON.parse(raw)
    const userId = String(u.id || u.userId || '').trim()
    if (!userId) return null
    return {
      userId,
      displayName: String(u.displayName || u.email || 'You'),
      email: u.email ? String(u.email) : undefined,
    }
  } catch {
    return null
  }
}

const DEMO = [
  { userId: 'test_user_a', displayName: 'Demo A' },
  { userId: 'test_user_b', displayName: 'Demo B' },
]

export function YtDashboardPage() {
  const session = useMemo(() => readSessionUser(), [])
  const [tab, setTab] = useState<'home' | 'youtube' | 'friends' | 'share'>('home')
  const [demoIx, setDemoIx] = useState(0)
  const [ytUrl, setYtUrl] = useState('')
  const [msg, setMsg] = useState('')
  const [log, setLog] = useState<string[]>([])
  const [your2, setYour2] = useState('')
  const [cloud, setCloud] = useState<CloudUser | null>(null)
  const [busy, setBusy] = useState(false)

  const active = session || DEMO[demoIx]

  useEffect(() => {
    void loadCloud()
  }, [active.userId])

  async function loadCloud() {
    setBusy(true)
    const u = await ensureCloudIdentity({
      userId: active.userId,
      displayName: active.displayName,
      email: 'email' in active ? active.email : null,
    })
    setCloud(u)
    setBusy(false)
  }

  const sharePreview = useMemo(() => {
    if (!your2.trim()) return ''
    return '/keepclip yt_share your2code:' + your2
  }, [your2])

  return (
    <div className="page dash yt-dash">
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

        <CloudBadge server={2} cloudId={cloud?.cloudId_s2} userId={active.userId} />

        {!session && (
          <div className="demo-users">
            <p className="fine muted">No login session — demo isolation (two users)</p>
            {DEMO.map((u, i) => (
              <button
                key={u.userId}
                type="button"
                className={'btn btn-sm ' + (demoIx === i ? 'btn-accent' : 'btn-ghost')}
                onClick={() => setDemoIx(i)}
              >
                {u.displayName}
              </button>
            ))}
          </div>
        )}

        {session && (
          <p className="fine muted">
            Signed in as <strong>{session.displayName}</strong> · Second Cloud only
          </p>
        )}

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
              <h2 className="view-title" style={{ fontSize: '1.15rem' }}>
                Second Cloud
              </h2>
              <p className="muted">
                Separated from Main Cloud. Clips from TikTok / Instagram / Threads stay on{' '}
                <a href="/dashboard">Server 1</a>. This space is YouTube queues, friends chat, and Your2Code
                for Discord <code>/keepclip yt_share</code>.
              </p>
              <button type="button" className="btn btn-ink" disabled={busy} onClick={() => void loadCloud()}>
                {busy ? 'Refreshing…' : 'Refresh cloud ID'}
              </button>
              <p className="fine mono dim" style={{ marginTop: 12 }}>
                S1 (reference): {cloud?.cloudId_s1 || '…'}
              </p>
            </section>
          )}

          {tab === 'youtube' && (
            <section className="view">
              <p className="muted">
                Queue as <strong>{active.displayName}</strong>
              </p>
              <form
                className="linkbar"
                onSubmit={(e) => {
                  e.preventDefault()
                  if (!ytUrl.trim()) return
                  setLog((L) => [`[${active.displayName}] YT ${ytUrl.trim()}`, ...L].slice(0, 30))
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
                  .filter((l) => l.includes('YT '))
                  .map((line, i) => (
                    <li key={i}>{line}</li>
                  ))}
              </ul>
            </section>
          )}

          {tab === 'friends' && (
            <section className="view">
              <p className="muted">
                Chat as <strong>{active.displayName}</strong> (local log; server sync later)
              </p>
              <textarea
                value={msg}
                onChange={(e) => setMsg(e.target.value)}
                rows={3}
                className="yt-textarea"
                placeholder="Message…"
              />
              <button
                type="button"
                className="btn btn-accent"
                style={{ marginTop: 8 }}
                onClick={() => {
                  if (!msg.trim()) return
                  setLog((L) => [`[${active.displayName}] ${msg.trim()}`, ...L].slice(0, 40))
                  setMsg('')
                }}
              >
                Send
              </button>
              <div style={{ marginTop: 16 }}>
                {log
                  .filter((l) => !l.includes('YT '))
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
                Your2Code · <strong>{active.displayName}</strong> · path{' '}
                <code className="mono">/share/kc-yt/&lt;code&gt;</code>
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
              <p className="fine dim mono">{sharePreview || 'Enter a code'}</p>
            </section>
          )}
        </main>
      </div>
    </div>
  )
}
