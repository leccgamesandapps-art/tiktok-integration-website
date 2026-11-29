import { useEffect, useMemo, useState, type FormEvent } from 'react'
import {
  getUserById,
  isAdminUnlocked,
  listAllUsers,
  lockAdmin,
  unlockAdmin,
  type AdminUserRow,
} from '../admin'
import { Logo } from '../components/Brand'
import { fmtDate, fmtDateTime, useHash } from '../lib'

export function AdminPage() {
  const hash = useHash()
  const [unlocked, setUnlocked] = useState(() => isAdminUnlocked())

  // Sync session + hash: empty → lock or dashboard; locked users stay on #lock
  useEffect(() => {
    const ok = isAdminUnlocked()
    setUnlocked(ok)
    if (!hash || hash === '') {
      location.hash = ok ? 'dashboard' : 'lock'
      return
    }
    if (!ok && hash !== 'lock') {
      location.hash = 'lock'
    }
  }, [hash])

  if (!unlocked || hash === 'lock') {
    return (
      <AdminLock
        onUnlock={() => {
          setUnlocked(true)
          location.hash = 'dashboard'
        }}
      />
    )
  }

  if (hash.startsWith('view_')) {
    return <AdminUserDetail userId={hash.slice('view_'.length)} />
  }

  // dashboard / dashbroad typo support
  return <AdminDashboard />
}

function AdminLock({ onUnlock }: { onUnlock: () => void }) {
  const [id, setId] = useState('')
  const [pw, setPw] = useState('')
  const [err, setErr] = useState('')
  const [busy, setBusy] = useState(false)

  const submit = (e: FormEvent) => {
    e.preventDefault()
    setBusy(true)
    setErr('')
    if (unlockAdmin(id, pw)) {
      onUnlock()
      setBusy(false)
      return
    }
    setErr('Wrong admin id or password.')
    setBusy(false)
  }

  return (
    <div className="page start">
      <div className="grain" aria-hidden />
      <main className="start-main" style={{ margin: '0 auto' }}>
        <div className="auth-card rise">
          <Logo />
          <p className="kicker">Admin</p>
          <h1>Admin lock</h1>
          <p className="muted">Enter admin id and password to open the dashboard.</p>
          <form onSubmit={submit}>
            <label className="field">
              <span>Admin id</span>
              <input value={id} onChange={(e) => setId(e.target.value)} autoComplete="username" autoFocus />
            </label>
            <label className="field">
              <span>Admin password</span>
              <input
                type="password"
                value={pw}
                onChange={(e) => setPw(e.target.value)}
                autoComplete="current-password"
              />
            </label>
            {err && <p className="field-error">{err}</p>}
            <button className="btn btn-ink btn-block" type="submit" disabled={busy}>
              {busy ? 'Checking…' : 'Unlock'}
            </button>
          </form>
          <p className="fine center dim mono">keepclip-admin</p>
        </div>
      </main>
    </div>
  )
}

function AdminDashboard() {
  const [q, setQ] = useState('')
  const [tick, setTick] = useState(0)
  const rows = useMemo(() => listAllUsers(), [tick])

  const filtered = rows.filter((r) => {
    const hay = `${r.user.displayName} ${r.user.email || ''} ${r.user.id}`.toLowerCase()
    return hay.includes(q.toLowerCase())
  })

  const totalSaves = rows.reduce((n, r) => n + r.totalCount, 0)
  const totalVideos = rows.reduce((n, r) => n + r.videoCount, 0)
  const totalLibs = rows.reduce((n, r) => n + r.pictureCount, 0)

  return (
    <div className="page">
      <header
        className="topbar"
        style={{
          padding: '16px 20px',
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          flexWrap: 'wrap',
          gap: 12,
          borderBottom: '1px solid rgba(0,0,0,0.08)',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
          <Logo />
          <span className="mono dim">Admin</span>
        </div>
        <div style={{ display: 'flex', gap: 8 }}>
          <button type="button" className="btn btn-sm btn-ghost" onClick={() => setTick((t) => t + 1)}>
            Refresh
          </button>
          <button
            type="button"
            className="btn btn-sm btn-danger"
            onClick={() => {
              lockAdmin()
              location.hash = 'lock'
            }}
          >
            Lock admin
          </button>
        </div>
      </header>

      <section className="view rise" style={{ maxWidth: 960, margin: '0 auto', padding: 20 }}>
        <p className="kicker">Admin · dashboard</p>
        <h1 className="view-title">Users on this device</h1>
        <p className="muted">Keepclip cloud vault in this browser only (not a global server list).</p>

        <div
          style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fit, minmax(140px, 1fr))',
            gap: 12,
            margin: '16px 0 20px',
          }}
        >
          <Stat label="Users" value={String(rows.length)} />
          <Stat label="Saves" value={String(totalSaves)} />
          <Stat label="Videos" value={String(totalVideos)} />
          <Stat label="Libraries" value={String(totalLibs)} />
        </div>

        <input
          className="search"
          value={q}
          onChange={(e) => setQ(e.target.value)}
          placeholder="Search name, email, or user id"
          aria-label="Search users"
          style={{ marginBottom: 16, width: '100%', maxWidth: 400 }}
        />

        {rows.length === 0 ? (
          <div className="empty">
            <p>No users on this device yet. Sign up on Start, then refresh here.</p>
            <a className="btn btn-ink" href="/start#signup">
              Open Start
            </a>
          </div>
        ) : filtered.length === 0 ? (
          <div className="empty">
            <p>No users match “{q}”.</p>
          </div>
        ) : (
          <div style={{ overflowX: 'auto' }}>
            <table style={{ width: '100%', borderCollapse: 'collapse', textAlign: 'left', fontSize: 14 }}>
              <thead>
                <tr style={{ borderBottom: '2px solid rgba(0,0,0,0.1)' }}>
                  <th style={{ padding: '10px 8px' }}>Name</th>
                  <th style={{ padding: '10px 8px' }}>Email</th>
                  <th style={{ padding: '10px 8px' }}>Saves</th>
                  <th style={{ padding: '10px 8px' }}>Auth code</th>
                  <th style={{ padding: '10px 8px' }}>User id</th>
                </tr>
              </thead>
              <tbody>
                {filtered.map((r) => (
                  <tr key={r.user.id} style={{ borderBottom: '1px solid rgba(0,0,0,0.06)' }}>
                    <td style={{ padding: '10px 8px' }}>
                      <strong>{r.user.displayName}</strong>
                      <div className="mono dim" style={{ fontSize: 12 }}>
                        {r.user.signInMethod}
                      </div>
                    </td>
                    <td style={{ padding: '10px 8px' }}>{r.user.email || '—'}</td>
                    <td style={{ padding: '10px 8px' }} className="mono">
                      {r.totalCount}
                      <span className="dim"> ({r.videoCount}v / {r.pictureCount}L)</span>
                    </td>
                    <td style={{ padding: '10px 8px' }} className="mono">
                      {r.user.authCode || '—'}
                    </td>
                    <td style={{ padding: '10px 8px' }}>
                      <a href={`#view_${r.user.id}`} className="mono accent" style={{ wordBreak: 'break-all' }}>
                        {r.user.id.slice(0, 8)}…
                      </a>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  )
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div className="panel" style={{ padding: '12px 14px', margin: 0 }}>
      <div className="mono dim" style={{ fontSize: 12 }}>
        {label}
      </div>
      <div style={{ fontSize: '1.5rem', fontWeight: 700 }}>{value}</div>
    </div>
  )
}

function AdminUserDetail({ userId }: { userId: string }) {
  const [row, setRow] = useState<AdminUserRow | null>(null)

  useEffect(() => {
    setRow(getUserById(userId))
  }, [userId])

  if (!row) {
    return (
      <div className="page">
        <section className="view" style={{ maxWidth: 720, margin: '0 auto', padding: 20 }}>
          <a className="back" href="#dashboard">
            ← All users
          </a>
          <div className="empty">
            <p>User not found in this device vault.</p>
          </div>
        </section>
      </div>
    )
  }

  const u = row.user
  return (
    <div className="page">
      <section className="view rise" style={{ maxWidth: 720, margin: '0 auto', padding: 20 }}>
        <a className="back" href="#dashboard">
          ← All users
        </a>
        <p className="kicker">Admin · user detail</p>
        <h1 className="view-title">{u.displayName}</h1>
        <div className="panel">
          <dl className="facts">
            <div>
              <dt>UserID</dt>
              <dd className="mono" style={{ wordBreak: 'break-all' }}>
                {u.id}
              </dd>
            </div>
            <div>
              <dt>Name</dt>
              <dd>{u.displayName}</dd>
            </div>
            <div>
              <dt>Email</dt>
              <dd>{u.email || '—'}</dd>
            </div>
            <div>
              <dt>Password</dt>
              <dd className="mono">{u.password || '(not set / TikTok only)'}</dd>
            </div>
            <div>
              <dt>Authorization code (2FA)</dt>
              <dd className="mono">{u.authCode || '(none)'}</dd>
            </div>
            <div>
              <dt>Total saved</dt>
              <dd>
                {row.totalCount} (videos {row.videoCount} · libraries {row.pictureCount})
              </dd>
            </div>
            <div>
              <dt>Member since</dt>
              <dd>{fmtDate(u.createdAt)}</dd>
            </div>
            <div>
              <dt>Date recovery</dt>
              <dd>{u.lastRecoveryAt ? fmtDateTime(u.lastRecoveryAt) : 'Never'}</dd>
            </div>
            <div>
              <dt>Sign-in method</dt>
              <dd>{u.signInMethod}</dd>
            </div>
          </dl>
        </div>

        {row.saved.length > 0 && (
          <div className="panel" style={{ marginTop: 16 }}>
            <h2>Saved items ({row.saved.length})</h2>
            <ul style={{ listStyle: 'none', padding: 0, margin: 0 }}>
              {row.saved.slice(0, 30).map((s) => (
                <li key={s.videoId} style={{ padding: '8px 0', borderBottom: '1px solid rgba(0,0,0,0.06)' }}>
                  <strong>{s.caption.slice(0, 80)}</strong>
                  <div className="mono dim" style={{ fontSize: 12 }}>
                    @{s.username} · {s.mediaType || 'video'} · {fmtDate(s.savedAt)}
                  </div>
                </li>
              ))}
            </ul>
          </div>
        )}
      </section>
    </div>
  )
}
