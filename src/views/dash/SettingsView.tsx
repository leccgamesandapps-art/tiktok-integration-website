import { useState } from 'react'
import { Avatar } from '../../components/Brand'
import { IconLogout } from '../../components/Icons'
import { toast } from '../../components/Toast'
import { actions, fmtCount, fmtDate, useStore } from '../../lib'
import { ConnectButton } from './HomeView'

export function SettingsView() {
  const { user, saved } = useStore()
  const [showCode, setShowCode] = useState(false)
  if (!user) return null
  const t = user.tiktok
  const totalMB = saved.reduce((n, v) => n + v.sizeMB, 0)

  return (
    <section className="view rise">
      <p className="kicker">Settings</p>
      <h1 className="view-title">Account & TikTok</h1>

      <div className="settings-grid">
        <div className="panel">
          <h2>Keepclip account</h2>
          <dl className="facts">
            <div>
              <dt>Name</dt>
              <dd>{user.displayName}</dd>
            </div>
            <div>
              <dt>Email</dt>
              <dd>{user.email ?? <span className="dim">Not set — signed up with TikTok</span>}</dd>
            </div>
            <div>
              <dt>Signs in with</dt>
              <dd>{user.signInMethod === 'tiktok' ? 'TikTok' : 'Email & password'}</dd>
            </div>
            <div>
              <dt>Member since</dt>
              <dd>{fmtDate(user.createdAt)}</dd>
            </div>
            <div>
              <dt>Your private cloud</dt>
              <dd>
                {saved.length} items · {totalMB.toFixed(1)} MB — only you can open, save, download, or delete these
              </dd>
            </div>
          </dl>
        </div>

        <div className="panel">
          <h2>TikTok</h2>
          {t ? (
            <>
              <div className="mini-profile">
                <Avatar name={t.name} hue={t.avatarHue} size={52} />
                <div>
                  <strong>{t.name}</strong>
                  <span className="mono accent">@{t.username}</span>
                </div>
              </div>
              <dl className="facts">
                <div>
                  <dt>Description</dt>
                  <dd>{t.bio}</dd>
                </div>
                <div>
                  <dt>Followers</dt>
                  <dd>{fmtCount(t.followers)}</dd>
                </div>
                <div>
                  <dt>Videos</dt>
                  <dd>{t.videoCount}</dd>
                </div>
                <div>
                  <dt>Connected</dt>
                  <dd>{fmtDate(t.connectedAt)}</dd>
                </div>
              </dl>
            </>
          ) : (
            <div className="connect-inline">
              <p className="muted">No TikTok account connected. You can still save videos to your private cloud.</p>
              <ConnectButton />
            </div>
          )}
        </div>
      </div>

      {/* 2FA / recovery methods */}
      <div className="panel" style={{ marginTop: 16 }}>
        <h2>2FA · recovery methods</h2>
        <p className="muted" style={{ marginBottom: 12 }}>
          Two ways to protect account recovery — like authenticator apps. Email is closed for now so we don’t pile up
          unresolved issues before release.
        </p>

        <div className="settings-grid">
          <div className="panel" style={{ boxShadow: 'none', border: '1px solid var(--line, #e5e0d8)' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
              <h2 style={{ margin: 0, fontSize: '1rem' }}>Email code</h2>
              <span className="badge badge-warn">Unavailable</span>
            </div>
            <p className="muted" style={{ marginTop: 8 }}>
              Send a one-time code to your inbox. <strong>Closed</strong> until real email sending is ready — avoids
              broken recovery tickets before release.
            </p>
            <button type="button" className="btn btn-ghost btn-block" disabled>
              Enable email 2FA — unavailable
            </button>
          </div>

          <div className="panel" style={{ boxShadow: 'none', border: '1px solid var(--line, #e5e0d8)' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
              <h2 style={{ margin: 0, fontSize: '1rem' }}>Authorization code</h2>
              <span className="badge">Available</span>
            </div>
            <p className="muted" style={{ marginTop: 8 }}>
              Permanent code for forgot-password. Store it in <strong>Google Authenticator</strong>, a password manager,
              or notes — same idea as a backup code.
            </p>
            {user.authCode ? (
              <>
                <p className="mono" style={{ letterSpacing: '0.14em', fontSize: '1.25rem', margin: '12px 0' }}>
                  {showCode ? user.authCode : '••••••••'}
                </p>
                <div className="actions" style={{ flexWrap: 'wrap' }}>
                  <button type="button" className="btn btn-sm btn-ghost" onClick={() => setShowCode((s) => !s)}>
                    {showCode ? 'Hide' : 'Show'} code
                  </button>
                  <button
                    type="button"
                    className="btn btn-sm btn-ink"
                    onClick={() => {
                      navigator.clipboard?.writeText(user.authCode || '')
                      toast('Authorization code copied')
                    }}
                  >
                    Copy
                  </button>
                  <button
                    type="button"
                    className="btn btn-sm btn-ghost"
                    onClick={() => {
                      if (!confirm('Generate a new Authorization code? The old one will stop working for recovery.')) return
                      const next = actions.regenerateAuthCode()
                      if (next) {
                        setShowCode(true)
                        toast('New Authorization code created')
                      }
                    }}
                  >
                    Regenerate
                  </button>
                </div>
              </>
            ) : (
              <button
                type="button"
                className="btn btn-ink btn-block"
                onClick={() => {
                  const next = actions.regenerateAuthCode()
                  if (next) {
                    setShowCode(true)
                    toast('Authorization code created')
                  }
                }}
              >
                Create Authorization code
              </button>
            )}
          </div>
        </div>
      </div>

      <div className="panel logout-panel">
        <div>
          <h2>Log out</h2>
          <p className="muted">
            Your files stay in <strong>your</strong> private Keepclip cloud on this device.
          </p>
        </div>
        <button
          type="button"
          className="btn btn-danger"
          onClick={() => {
            actions.logout()
            location.href = '/start#signin'
          }}
        >
          <IconLogout /> Log out
        </button>
      </div>
    </section>
  )
}
