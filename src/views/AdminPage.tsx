import { useEffect, useState, type FormEvent } from 'react'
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
  const unlocked = isAdminUnlocked()

  useEffect(() => {
    if (!hash || hash === '') {
      location.hash = unlocked ? 'dashboard' : 'lock'
      return
    }
    if (!unlocked && hash !== 'lock') {
      location.hash = 'lock'
    }
  }, [hash, unlocked])

  if (!unlocked || hash === 'lock') {
    return <AdminLock />
  }

  if (hash.startsWith('view_')) {
    const userId = hash.slice('view_'.length)
    return <AdminUserDetail userId={userId} />
  }

  return <AdminDashboard />
}

function AdminLock() {
  const [id, setId] = useState('')
  const [pw, setPw] = useState('')
  const [err, setErr] = useState('')

  const submit = (e: FormEvent) => {
    e.preventDefault()
    if (unlockAdmin(id, pw)) {
      location.hash = 'dashboard'
      location.reload()
      return
    }
    setErr('Wrong admin id or password.')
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
            <button className="btn btn-ink btn-block" type="submit">
              Unlock
            </button>
          </form>
        </div>
      </main>
    </div>
  )
}

function AdminDashboard() {
  const rows = listAllUsers()

  return (
    <div className="page">
      <header className="topbar" style={{ padding: '16px 20px', display: 'flex', justifyContent: 'space-between' }}>
        <Logo />
        <button
          type="button"
          className="btn btn-ghost"
          onClick={() => {
            lockAdmin()
            location.hash = 'lock'
            location.reload()
          }}
        >
          Lock admin
        </button>
      </header>
      <section className="view rise" style={{ maxWidth: 900, margin: '0 auto', padding: 20 }}>
        <p className="kicker">Admin · dashboard</p>
        <h1 className="view-title">All users</h1>
        <p className="muted">Accounts stored in this browser’s Keepclip cloud vault.</p>
        {rows.length === 0 ? (
          <div className="empty">
            <p>No users on this device yet.</p>
          </div>
        ) : (
          <table className="facts" style={{ width: '100%', textAlign: 'left' }}>
            <thead>
              <tr>
                <th>Name</th>
                <th>Email</th>
                <th>Id</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => (
                <tr key={r.user.id}>
                  <td>{r.user.displayName}</td>
                  <td>{r.user.email || '—'}</td>
                  <td>
                    <a href={`#view_${r.user.id}`} className="mono accent">
                      {r.user.id}
                    </a>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </section>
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
        <section className="view">
          <a href="#dashboard">← Back</a>
          <p>User not found.</p>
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
        <p className="kicker">Admin · user</p>
        <h1 className="view-title">{u.displayName}</h1>
        <div className="panel">
          <dl className="facts">
            <div>
              <dt>UserID</dt>
              <dd className="mono">{u.id}</dd>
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
              <dt>Authorization code</dt>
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
      </section>
    </div>
  )
}
