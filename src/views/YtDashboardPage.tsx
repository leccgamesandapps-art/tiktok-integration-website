import { useMemo, useState } from 'react'
import { Brand } from '../components/Brand'

/** Server 2 — YouTube + friends; Your2Code → /share/kc-yt/ */
export function YtDashboardPage() {
  const [tab, setTab] = useState<'youtube' | 'friends' | 'share'>('youtube')
  const [ytUrl, setYtUrl] = useState('')
  const [msg, setMsg] = useState('')
  const [log, setLog] = useState<string[]>([])
  const [your2, setYour2] = useState('')

  const sharePreview = useMemo(() => {
    if (!your2.trim()) return ''
    return 'Your2Code will create: https://keepclip.vercel.app/share/kc-yt/<sharecode>'
  }, [your2])

  return (
    <div className="dash">
      <header className="dash-top" style={{ display: 'flex', gap: 16, alignItems: 'center', padding: 16 }}>
        <Brand />
        <div>
          <p className="kicker" style={{ margin: 0 }}>
            Server 2 · Secret cloud
          </p>
          <h1 style={{ margin: 0, fontSize: '1.25rem' }}>YouTube & Friends</h1>
        </div>
        <nav style={{ marginLeft: 'auto', display: 'flex', gap: 8 }}>
          <a className="btn btn-sm btn-ghost" href="/dashboard">
            Server 1 cloud
          </a>
          <a className="btn btn-sm btn-ghost" href="/start">
            Account
          </a>
        </nav>
      </header>

      <div className="seg" style={{ margin: '0 16px 16px', flexWrap: 'wrap' }}>
        <button type="button" className={tab === 'youtube' ? 'on' : ''} onClick={() => setTab('youtube')}>
          YouTube
        </button>
        <button type="button" className={tab === 'friends' ? 'on' : ''} onClick={() => setTab('friends')}>
          Friends chat
        </button>
        <button type="button" className={tab === 'share' ? 'on' : ''} onClick={() => setTab('share')}>
          Your2Code share
        </button>
      </div>

      <main style={{ padding: 16, maxWidth: 720 }}>
        {tab === 'youtube' && (
          <section className="view">
            <p className="muted">
              Paste public YouTube links into <strong>Server 2</strong> (separate from TikTok / Instagram / Threads on
              dashboard).
            </p>
            <form
              className="linkbar"
              onSubmit={(e) => {
                e.preventDefault()
                if (!ytUrl.trim()) return
                setLog((L) => [`Queued YouTube: ${ytUrl.trim()}`, ...L].slice(0, 20))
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
                Save
              </button>
            </form>
            <p className="fine dim">Full YouTube resolver + permanent blob archive is next.</p>
            <ul className="fine">
              {log.map((line, i) => (
                <li key={i}>{line}</li>
              ))}
            </ul>
          </section>
        )}

        {tab === 'friends' && (
          <section className="view">
            <p className="muted">Message friends: text, file attachments, and link attachments (Server 2 only).</p>
            <textarea
              value={msg}
              onChange={(e) => setMsg(e.target.value)}
              rows={4}
              style={{ width: '100%', borderRadius: 12, padding: 12 }}
              placeholder="Write a message…"
            />
            <div className="actions" style={{ marginTop: 12 }}>
              <button
                type="button"
                className="btn btn-accent"
                onClick={() => {
                  if (!msg.trim()) return
                  setLog((L) => [`You: ${msg.trim()}`, ...L].slice(0, 40))
                  setMsg('')
                }}
              >
                Send text
              </button>
              <button type="button" className="btn btn-ghost" disabled title="Coming soon">
                Attach file
              </button>
              <button type="button" className="btn btn-ghost" disabled title="Coming soon">
                Attach link
              </button>
            </div>
            <div style={{ marginTop: 16 }}>
              {log.map((line, i) => (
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
              <strong>Your2Code</strong> is only for Server 2. It is different from dashboard <strong>YourCode</strong>.
            </p>
            <p className="fine">
              Public link: <code className="mono">/share/kc-yt/&lt;sharecode&gt;</code>
            </p>
            <p className="fine">
              Discord: <code className="mono">/keepclip yt_share your2code:…</code>
            </p>
            <label className="fine">
              Your2Code
              <input
                value={your2}
                onChange={(e) => setYour2(e.target.value.toLowerCase().replace(/[^a-z0-9_-]/g, '').slice(0, 32))}
                placeholder="e.g. cast24"
                style={{ display: 'block', width: '100%', marginTop: 6, padding: 10, borderRadius: 10 }}
              />
            </label>
            <p className="fine dim">{sharePreview}</p>
            <button type="button" className="btn btn-ink" style={{ marginTop: 8 }} disabled>
              Save Your2Code (API next)
            </button>
          </section>
        )}
      </main>
    </div>
  )
}
