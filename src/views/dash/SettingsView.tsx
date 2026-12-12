import { useEffect, useState, type FormEvent, type CSSProperties, type ReactNode } from 'react'
import { Avatar } from '../../components/Brand'
import { IconLogout } from '../../components/Icons'
import { Modal } from '../../components/Modal'
import { toast } from '../../components/Toast'
import { actions, fmtCount, fmtDate, useStore } from '../../lib'
import { otpauthUrl, totpQrImageUrl } from '../../totp'
import { ConnectButton } from './HomeView'

const DISCORD_INVITE = 'https://discord.gg/z5Xa3AqWeY'

const rowStyle: CSSProperties = {
  display: 'block',
  padding: '12px 0',
  borderBottom: '1px solid var(--rule, #d6cab2)',
  minWidth: 0,
  maxWidth: '100%',
}

const labelStyle: CSSProperties = {
  display: 'block',
  font: '0.68rem var(--mono, ui-monospace, monospace)',
  textTransform: 'uppercase',
  letterSpacing: '0.08em',
  color: 'var(--ink-3, #8a8173)',
  marginBottom: 4,
}

const valueStyle: CSSProperties = {
  display: 'block',
  margin: 0,
  fontSize: '0.92rem',
  lineHeight: 1.4,
  overflowWrap: 'anywhere',
  wordBreak: 'break-word',
  maxWidth: '100%',
  minWidth: 0,
}

function Fact({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div style={rowStyle}>
      <span style={labelStyle}>{label}</span>
      <div style={valueStyle}>{children}</div>
    </div>
  )
}

export function SettingsView() {
  const { user, saved } = useStore()
  const [setupOpen, setSetupOpen] = useState(false)
  const [secret, setSecret] = useState<string | null>(null)
  const [verifyCode, setVerifyCode] = useState('')
  const [verifyErr, setVerifyErr] = useState('')
  const [busy, setBusy] = useState(false)
  const [showBackup, setShowBackup] = useState(false)
  const [discord, setDiscord] = useState<{
    linked: boolean
    discordUsername?: string | null
    discordUserId?: string | null
    linkedAt?: string | null
  } | null>(null)

  useEffect(() => {
    if (!user) return
    let cancelled = false
    // Must match DiscordPage: /api/discord?action=status (NOT /api/discord/status)
    fetch(`/api/discord?action=status&keepclipUserId=${encodeURIComponent(user.id)}`)
      .then((r) => r.json())
      .then((j) => {
        if (!cancelled && j?.ok) {
          setDiscord({
            linked: !!j.linked,
            discordUsername: j.discordUsername,
            discordUserId: j.discordUserId,
            linkedAt: j.linkedAt,
          })
        }
      })
      .catch(() => {})
    return () => {
      cancelled = true
    }
  }, [user?.id])

  if (!user) return null
  const t = user.tiktok
  const totalMB = saved.reduce((n, v) => n + v.sizeMB, 0)
  const accountLabel = user.email || user.displayName || 'user'

  const startSetup = () => {
    const s = actions.beginTotpSetup()
    if (!s) {
      toast('Log in first')
      return
    }
    setSecret(s)
    setVerifyCode('')
    setVerifyErr('')
    setSetupOpen(true)
  }

  const cancelSetup = () => {
    actions.cancelTotpSetup()
    setSetupOpen(false)
    setSecret(null)
    setVerifyCode('')
    setVerifyErr('')
  }

  const submitVerify = async (e: FormEvent) => {
    e.preventDefault()
    setBusy(true)
    setVerifyErr('')
    const ok = await actions.confirmTotp(verifyCode)
    setBusy(false)
    if (!ok) {
      setVerifyErr('Wrong or expired code. Wait for a new code in the app and try again.')
      return
    }
    setSetupOpen(false)
    setSecret(null)
    toast('Authenticator connected')
  }

  return (
    <section className="view rise">
      <p className="kicker">Settings</p>
      <h1 className="view-title">Account & TikTok</h1>

      <div className="settings-grid">
        <div className="panel" style={{ overflow: 'visible', minWidth: 0, maxWidth: '100%' }}>
          <h2>Keepclip account</h2>
          <div style={{ marginTop: 8, minWidth: 0, maxWidth: '100%' }}>
            <Fact label="Name">{user.displayName}</Fact>
            <Fact label="Email">
              {user.email ?? <span className="dim">Not set — signed up with TikTok</span>}
            </Fact>
            <Fact label="Signs in with">{user.signInMethod === 'tiktok' ? 'TikTok' : 'Email & password'}</Fact>
            <Fact label="Member since">{fmtDate(user.createdAt)}</Fact>
            <Fact label="Your private cloud">
              {saved.length} items · {totalMB.toFixed(1)} MB
            </Fact>
          </div>
        </div>

        <div className="panel" style={{ overflow: 'visible', minWidth: 0, maxWidth: '100%' }}>
          <h2>TikTok</h2>
          {t ? (
            <>
              <div className="mini-profile">
                <Avatar name={t.name} hue={t.avatarHue} size={52} />
                <div style={{ minWidth: 0 }}>
                  <strong style={{ wordBreak: 'break-word' }}>{t.name}</strong>
                  <span className="mono accent" style={{ wordBreak: 'break-all' }}>
                    @{t.username}
                  </span>
                </div>
              </div>
              <div style={{ marginTop: 8, minWidth: 0 }}>
                <Fact label="Description">{t.bio || <span className="dim">—</span>}</Fact>
                <Fact label="Followers">{fmtCount(t.followers)}</Fact>
                <Fact label="Connected">{fmtDate(t.connectedAt)}</Fact>
              </div>
            </>
          ) : (
            <div className="connect-inline">
              <p className="muted">No TikTok account connected.</p>
              <ConnectButton />
            </div>
          )}
        </div>
      </div>

      <div className="panel" style={{ marginTop: 16 }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 12, flexWrap: 'wrap' }}>
          <h2 style={{ margin: 0 }}>Discord</h2>
          <span className={`badge ${discord?.linked ? '' : 'badge-warn'}`}>
            {discord === null ? '…' : discord.linked ? 'Connected' : 'Not connected'}
          </span>
        </div>
        <p className="muted" style={{ marginTop: 8 }}>
          Link Discord to verify membership and unlock server-linked features. Get a code with{' '}
          <code className="mono">/keepclip connect</code> in our server.
        </p>
        {discord?.linked ? (
          <div style={{ marginTop: 12 }}>
            <Fact label="Discord">
              {discord.discordUsername ? `@${discord.discordUsername}` : discord.discordUserId || 'Linked'}
            </Fact>
            {discord.linkedAt && (
              <Fact label="Linked since">{new Date(discord.linkedAt).toLocaleString()}</Fact>
            )}
            <div className="actions" style={{ marginTop: 8 }}>
              <a className="btn btn-sm btn-ghost" href="/discord#connect">
                Manage link
              </a>
              <a className="btn btn-sm btn-ink" href={DISCORD_INVITE} target="_blank" rel="noopener noreferrer">
                Open server
              </a>
            </div>
          </div>
        ) : (
          <div className="actions" style={{ marginTop: 12, flexWrap: 'wrap' }}>
            <a className="btn btn-ink" href="/discord#connect">
              Connect to Discord
            </a>
            <a className="btn btn-ghost" href={DISCORD_INVITE} target="_blank" rel="noopener noreferrer">
              Discord server
            </a>
          </div>
        )}
      </div>

      <div className="panel" style={{ marginTop: 16 }}>
        <h2>2FA · authentication</h2>
        <p className="muted" style={{ marginBottom: 12 }}>
          Order: <strong>1)</strong> Create connection → <strong>2)</strong> Scan QR or enter key in Google Authenticator
          → <strong>3)</strong> Enter the time-based 6-digit code to verify.
        </p>

        <div className="settings-grid">
          <div className="panel" style={{ boxShadow: 'none', border: '1px solid var(--line, #e5e0d8)' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
              <h2 style={{ margin: 0, fontSize: '1rem' }}>Email code</h2>
              <span className="badge badge-warn">Unavailable</span>
            </div>
            <p className="muted" style={{ marginTop: 8 }}>
              Closed until real email is ready — avoids unresolved recovery issues before release.
            </p>
            <button type="button" className="btn btn-ghost btn-block" disabled>
              Email 2FA — unavailable
            </button>
          </div>

          <div className="panel" style={{ boxShadow: 'none', border: '1px solid var(--line, #e5e0d8)' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
              <h2 style={{ margin: 0, fontSize: '1rem' }}>Authenticator (TOTP)</h2>
              <span className={`badge ${user.totpEnabled ? '' : 'badge-warn'}`}>
                {user.totpEnabled ? 'Connected' : 'Not connected'}
              </span>
            </div>
            <p className="muted" style={{ marginTop: 8 }}>
              Google Authenticator, Authy, Microsoft Authenticator — time-based codes that change every 30 seconds.
            </p>
            {user.totpEnabled ? (
              <div className="actions" style={{ flexWrap: 'wrap' }}>
                <button
                  type="button"
                  className="btn btn-sm btn-danger"
                  onClick={() => {
                    if (!confirm('Disconnect authenticator? Recovery will need your backup Authorization code.')) return
                    actions.disableTotp()
                    toast('Authenticator disconnected')
                  }}
                >
                  Disconnect
                </button>
                <button type="button" className="btn btn-sm btn-ghost" onClick={startSetup}>
                  Reconnect / new key
                </button>
              </div>
            ) : (
              <button type="button" className="btn btn-ink btn-block" onClick={startSetup}>
                Create authentication connection
              </button>
            )}
          </div>

          <div className="panel" style={{ boxShadow: 'none', border: '1px solid var(--line, #e5e0d8)' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
              <h2 style={{ margin: 0, fontSize: '1rem' }}>Backup Authorization code</h2>
              <span className="badge">Available</span>
            </div>
            <p className="muted" style={{ marginTop: 8 }}>
              Static backup if you lose the authenticator app. Not a time-based code.
            </p>
            {user.authCode ? (
              <>
                <p className="mono" style={{ letterSpacing: '0.14em', fontSize: '1.15rem', overflowWrap: 'anywhere' }}>
                  {showBackup ? user.authCode : '••••••••'}
                </p>
                <div className="actions" style={{ flexWrap: 'wrap' }}>
                  <button type="button" className="btn btn-sm btn-ghost" onClick={() => setShowBackup((s) => !s)}>
                    {showBackup ? 'Hide' : 'Show'}
                  </button>
                  <button
                    type="button"
                    className="btn btn-sm btn-ink"
                    onClick={() => {
                      navigator.clipboard?.writeText(user.authCode || '')
                      toast('Copied')
                    }}
                  >
                    Copy
                  </button>
                  <button
                    type="button"
                    className="btn btn-sm btn-ghost"
                    onClick={() => {
                      if (!confirm('Regenerate backup code? Old one stops working.')) return
                      actions.regenerateAuthCode()
                      setShowBackup(true)
                      toast('New backup code')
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
                  actions.regenerateAuthCode()
                  setShowBackup(true)
                }}
              >
                Create backup code
              </button>
            )}
          </div>
        </div>
      </div>

      <div className="panel logout-panel">
        <div>
          <h2>Log out</h2>
          <p className="muted">Your files stay in your private cloud on this device.</p>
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

      <Modal open={setupOpen && !!secret} onClose={cancelSetup} title="Connect authenticator">
        {secret && (
          <div>
            <p className="muted">
              <strong>1.</strong> Open Google Authenticator (or Authy) → Add account → Scan QR code{' '}
              <em>or</em> enter the key manually.
            </p>
            <div style={{ textAlign: 'center', margin: '16px 0' }}>
              <img
                src={totpQrImageUrl(otpauthUrl(secret, accountLabel))}
                alt="Authenticator QR code"
                width={200}
                height={200}
                style={{ borderRadius: 12, background: '#fff' }}
              />
            </div>
            <p className="fine center">Or enter this key manually:</p>
            <p className="mono center" style={{ letterSpacing: '0.08em', wordBreak: 'break-all' }}>
              {secret}
            </p>
            <button
              type="button"
              className="btn btn-sm btn-ghost btn-block"
              onClick={() => {
                navigator.clipboard?.writeText(secret)
                toast('Key copied')
              }}
            >
              Copy key
            </button>

            <p className="muted" style={{ marginTop: 16 }}>
              <strong>2.</strong> Enter the <strong>6-digit code</strong> shown in the app (changes every 30 seconds).
            </p>
            <form onSubmit={submitVerify}>
              <label className="field">
                <span>Verification code</span>
                <input
                  value={verifyCode}
                  onChange={(e) => setVerifyCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
                  placeholder="000000"
                  inputMode="numeric"
                  autoComplete="one-time-code"
                  className="mono"
                  style={{ letterSpacing: '0.2em', fontSize: '1.25rem' }}
                  autoFocus
                />
              </label>
              {verifyErr && <p className="field-error">{verifyErr}</p>}
              <div className="modal-actions">
                <button type="submit" className="btn btn-ink" disabled={busy || verifyCode.length !== 6}>
                  {busy ? 'Verifying…' : 'Verify & connect'}
                </button>
                <button type="button" className="btn btn-ghost" onClick={cancelSetup}>
                  Cancel
                </button>
              </div>
            </form>
          </div>
        )}
      </Modal>
    </section>
  )
}
