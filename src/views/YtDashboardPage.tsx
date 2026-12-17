import { useEffect, useMemo, useState } from 'react'
import { Logo } from '../components/Brand'

type CloudUser = {
  userId: string
  displayName?: string | null
  cloudId_s1?: string
  cloudId_s2?: string
}

const USERS = [
  { userId: 'test_user_a', displayName: 'User A' },
  { userId: 'test_user_b', displayName: 'User B' },
]

/** Server 2 — YouTube + friends + Your2Code (two-user test) */
export function YtDashboardPage() {
  const [tab, setTab] = useState<'youtube' | 'friends' | 'share' | 'cloud'>('cloud')
  const [active, setActive] = useState(0)
  const [ytUrl, setYtUrl] = useState('')
  const [msg, setMsg] = useState('')
  const [log, setLog] = useState<string[]>([])
  const [your2, setYour2] = useState('')
  const [cloud, setCloud] = useState<Record<string, CloudUser>>({})
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState('')

  const me = USERS[active]

  useEffect(() => {
    void ensureCloud(USERS[0].userId, USERS[0].displayName)
    void ensureCloud(USERS[1].userId, USERS[1].displayName)
  }, [])

  async function ensureCloud(userId: string, displayName: string) {
    try {
      const res = await fetch('/api/db/cloud-id?action=ensure', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ userId, displayName }),
      })
      const j = await res.json()
      if (j.ok && j.user) {
        setCloud((c) => ({ ...c, [userId]: j.user }))
      } else {
        setCloud((c) => ({
          ...c,
          [userId]:
            c[userId] ||
            ({
              userId,
              displayName,
              cloudId_s1: 'kc1_local_' + userId.slice(-4),
              cloudId_s2: 'kc2_local_' + userId.slice(-4),
            } as CloudUser),
        }))
      }
    } catch {
      setCloud((c) => ({
        ...c,
        [userId]: {
          userId,
          displayName,
          cloudId_s1: 'kc1_local_' + userId.slice(-4),
          cloudId_s2: 'kc2_local_' + userId.slice(-4),
        },
      }))
    }
  }

  const sharePreview = useMemo(() => {
    if (!your2.trim()) return ''
    return 'Public link shape: /share/kc-yt/<sharecode> · Discord: /keepclip yt_share'
  }, [your2])

  return (
    <div className="dash">
      <header
        className="dash-top"
        style={{ display: 'flex', gap: 16, alignItems: 'center', padding: 16, flexWrap: 'wrap' }}
      >
        <Logo href="/" />
        <div>
          <p className="kicker" style={{ margin: 0 }}>
            Server 2 · Secret cloud
          </p>
          <h1 style={{ margin: 0, fontSize: '1.25rem' }}>YouTube & Friends</h1>
        </div>
        <nav style={{ marginLeft: 'auto', display: 'flex', gap: 8, flexWrap: 'wrap' }}>
          <a className="btn btn-sm btn-ghost" href="/dashboard">
            Server 1
          </a>
          <a className="btn btn-sm btn-ghost" href="/start">
            Account
          </a>
        </nav>
      </header>

      <div style={{ padding: '0 16px 12px', display: 'flex', gap: 8, flexWrap: 'wrap' }}>
        {USERS.map((u, i) => (
          <button
            key={u.userId}
            type="button"
            className={'btn btn-sm ' + (active === i ? 'btn-accent' : 'btn-ghost')}
            onClick={() => setActive(i)}
          >
            {u.displayName}
            {cloud[u.userId]?.cloudId_s2 ? (
              <span className="fine dim" style={{ marginLeft: 6 }}>
                {cloud[u.userId].cloudId_s2}
              </span>
            ) : null}
          </button>
        ))}
      </div>

      <div className="seg" style={{ margin: '0 16px 16px', flexWrap: 'wrap' }}>
        <button type="button" className={tab === 'cloud' ? 'on' : ''} onClick={() => setTab('cloud')}>
          Cloud IDs
        </button>
        <button type="button" className={tab === 'youtube' ? 'on' : ''} onClick={() => setTab('youtube')}>
          YouTube
        </button>
        <button type="button" className={tab === 'friends' ? 'on' : ''} onClick={() => setTab('friends')}>
          Friends chat
        </button>
        <button type="button" className={tab === 'share' ? 'on' : ''} onClick={() => setTab('share')}>
          Your2Code
        </button>
      </div>

      <main style={{ padding: 16, maxWidth: 720 }}>
        {err ? (
          <p className="fine" style={{ color: '#f66' }}>
            {err}
          </p>
        ) : null}

        {tab === 'cloud' && (
          <section className="view">
            <p className="muted">
              Two test identities. Each gets <strong>cloudId_s1</strong> (dashboard) and{' '}
              <strong>cloudId_s2</strong> (this page). Switch users above to test isolation.
            </p>
            <div style={{ display: 'grid', gap: 12 }}>
              {USERS.map((u) => {
                const c = cloud[u.userId]
                return (
                  <div key={u.userId} style={{ border: '1px solid #333', borderRadius: 12, padding: 12 }}>
                    <strong>{u.displayName}</strong>
                    <p className="fine mono dim">userId: {u.userId}</p>
                    <p className="fine mono">S1: {c?.cloudId_s1 || '…'}</p>
                    <p className="fine mono">S2: {c?.cloudId_s2 || '…'}</p>
                  </div>
                )
              })}
            </div>
            <button
              type="button"
              className="btn btn-ink"
              style={{ marginTop: 12 }}
              disabled={busy}
              onClick={() => {
                setBusy(true)
                setErr('')
                Promise.all([
                  ensureCloud(USERS[0].userId, USERS[0].displayName),
                  ensureCloud(USERS[1].userId, USERS[1].displayName),
                ]).finally(() => setBusy(false))
              }}
            >
              {busy ? 'Refreshing…' : 'Refresh cloud IDs'}
            </button>
          </section>
        )}

        {tab === 'youtube' && (
          <section className="view">
            <p className="muted">
              Active: <strong>{me.displayName}</strong> · Server 2 only
            </p>
            <form
              className="linkbar"
              onSubmit={(e) => {
                e.preventDefault()
                if (!ytUrl.trim()) return
                setLog((L) => [`[${me.displayName}] YouTube: ${ytUrl.trim()}`, ...L].slice(0, 30))
                setYtUrl('')
              }}
            >
              <input
                value={ytUrl}
                onChange={(e) => setYtUrl(e.target.value)}
                placeholder="https://www.youtube.com/watch?v=… or youtu.be/…"
                inputMode="url"
              />
              <button type="submit" className="btn btn-accent">
                Queue
              </button>
            </form>
            <ul className="fine">
              {log
                .filter((l) => l.includes('YouTube'))
                .map((line, i) => (
                  <li key={i}>{line}</li>
                ))}
            </ul>
          </section>
        )}

        {tab === 'friends' && (
          <section className="view">
            <p className="muted">
              Chat as <strong>{me.displayName}</strong> (local log for two-user test)
            </p>
            <textarea
              value={msg}
              onChange={(e) => setMsg(e.target.value)}
              rows={3}
              style={{ width: '100%', borderRadius: 12, padding: 12 }}
              placeholder="Message…"
            />
            <button
              type="button"
              className="btn btn-accent"
              style={{ marginTop: 8 }}
              onClick={() => {
                if (!msg.trim()) return
                setLog((L) => [`[${me.displayName}] ${msg.trim()}`, ...L].slice(0, 40))
                setMsg('')
              }}
            >
              Send
            </button>
            <div style={{ marginTop: 16 }}>
              {log
                .filter((l) => !l.includes('YouTube'))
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
              <strong>Your2Code</strong> for Server 2. Active: <strong>{me.displayName}</strong>
            </p>
            <p className="fine mono">/share/kc-yt/<sharecode></p>
            <label className="fine">
              Your2Code
              <input
                value={your2}
                onChange={(e) =>
                  setYour2(e.target.value.toLowerCase().replace(/[^a-z0-9_-]/g, '').slice(0, 32))
                }
                placeholder="e.g. cast24"
                style={{ display: 'block', width: '100%', marginTop: 6, padding: 10, borderRadius: 10 }}
              />
            </label>
            <p className="fine dim">{sharePreview}</p>
          </section>
        )}
      </main>
    </div>
  )
}
