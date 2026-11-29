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

  useEffect(() => {
    const ok = isAdminUnlocked()
    setUnlocked(ok)
    if (!hash || hash === '') {
      location.hash = ok ? 'dashboard' : 'lock'
      return
    }
    if (!ok && hash !== 'lock') location.hash = 'lock'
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

  if (hash.startsWith('view_')) return <AdminUserDetail userId={hash.slice('view_'.length)} />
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
    <div className="page start admin-lock">
      <div className="grain" aria-hidden />
      <main className="start-main" style={{ margin: '0 auto' }}>
        <div className="auth-card glass rise">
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
    const hay = `${r.user.displayName} ${r.user.email || ''} ${r.user.id} ${r.user.authCode || ''}`.toLowerCase()
    return hay.includes(q.toLowerCase())
  })

  const totalSaves = rows.reduce((n, r) => n + r.totalCount, 0)
  const totalVideos = rows.reduce((n, r) => n + r.videoCount, 0)
  const totalLibs = rows.reduce((n, r) => n + r.pictureCount, 0)
  const recovered = rows.filter((r) => r.user.lastRecoveryAt).length

  return (
    <div className="page admin-page">
      <header className="admin-top">
        <div className="admin-top-left">
          <Logo />
          <span className="admin-pill">Admin</span>
        </div>
        <div className="admin-top-actions">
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
            Lock
          </button>
        </div>
      </header>

      <section className="view rise admin-body">
        <p className="kicker">Control room</p>
        <h1 className="view-title">Users on this device</h1>
        <p className="muted">Local vault only — not a global server. Hit Refresh after a recovery to see the new date.</p>

        <div className="admin-stats">
          <Stat label="Users" value={String(rows.length)} />
          <Stat label="Saves" value={String(totalSaves)} />
          <Stat label="Videos" value={String(totalVideos)} />
          <Stat label="Libraries" value={String(totalLibs)} />
          <Stat label="Recovered" value={String(recovered)} />
        </div>

        <input
          className="search admin-search"
          value={q}
          onChange={(e) => setQ(e.target.value)}
          placeholder="Search name, email, id, or auth code"
          aria-label="Search users"
        />

        {rows.length === 0 ? (
          <div className="empty">
            <p>No users on this device yet.</p>
            <a className="btn btn-ink" href="/start#signup">
              Open Start
            </a>
          </div>
        ) : filtered.length === 0 ? (
          <div className="empty">
            <p>No users match “{q}”.</p>
          </div>
        ) : (
          <div className="admin-table-wrap">
            <table className="admin-table">
              <thead>
                <tr>
                  <th>Name</th>
                  <th>Email</th>
                  <th>Saves</th>
                  <th>2FA</th>
                  <th>Last recovery</th>
                  <th>Id</th>
                </tr>
              </thead>
              <tbody>
                {filtered.map((r) => (
                  <tr key={r.user.id}>
                    <td>
                      <strong>{r.user.displayName}</strong>
                      <div className="mono dim tiny">{r.user.signInMethod}</div>
                    </td>
                    <td>{r.user.email || '—'}</td>
                    <td className="mono">
                      {r.totalCount}
                      <span className="dim"> · {r.videoCount}v / {r.pictureCount}L</span>
                    </td>
                    <td>
                      {r.user.totpEnabled ? (
                        <span className="badge">TOTP</span>
                      ) : (
                        <span className="dim">—</span>
                      )}
                    )}
                    </td>
                    <td className="mono">
                      {r.user.lastRecoveryAt ? fmtDateTime(r.user.lastRecoveryAt) : <span className="dim">Never</span>}
                    </td>
                    <td>
                      <a href={`#view_${r.user.id}`} className="mono accent">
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
    <div className="admin-stat">
      <div className="mono dim tiny">{label}</div>
      <div className="admin-stat-val">{value}</div>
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
      <div className="page admin-page">
        <section className="view admin-body">
          <a className="back" href="#dashboard">
            ← All users
          </a>
          <div className="empty">
            <p>User not found. Refresh the list.</p>
          </div>
        </section>
      </div>
    )
  }

  const u = row.user
  return (
    <div className="page admin-page">
      <section className="view rise admin-body narrow">
        <a className="back" href="#dashboard">
          ← All users
        </a>
        <p className="kicker">User detail</p>
        <h1 className="view-title">{u.displayName}</h1>

        <div className="panel glass">
          <dl className="facts">
            <div>
              <dt>UserID</dt>
              <dd className="mono break">{u.id}</dd>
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
              <dd className="mono">{u.password ? '•••••••• (hashed)' : '(not set / TikTok only)'}</dd>
            </div>
            <div>
              <dt>Backup auth code</dt>
              <dd className="mono">{u.authCode || '(none)'}</dd>
            </div>
            <div>
              <dt>Authenticator (TOTP)</dt>
              <dd>{u.totpEnabled ? 'Connected' : 'Not connected'}</dd>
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
              <dd className={u.lastRecoveryAt ? '' : 'dim'}>
                {u.lastRecoveryAt ? fmtDateTime(u.lastRecoveryAt) : 'Never'}
              </dd>
            </div>
            <div>
              <dt>Sign-in method</dt>
              <dd>{u.signInMethod}</dd>
            </div>
          </dl>
        </div>

        {row.saved.length > 0 && (
          <div className="panel glass" style={{ marginTop: 16 }}>
            <h2>Saved items ({row.saved.length})</h2>
            <ul className="admin-saves">
              {row.saved.slice(0, 40).map((s) => (
                <li key={s.videoId}>
                  <strong>{(s.caption || 'Untitled').slice(0, 90)}</strong>
                  <div className="mono dim tiny">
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
