import { useEffect, useState, type FormEvent, type ReactNode } from 'react'
import { Avatar } from '../../components/Brand'
import { IconLogout } from '../../components/Icons'
import { Modal } from '../../components/Modal'
import { toast } from '../../components/Toast'
import { actions, fmtCount, fmtDate, useStore } from '../../lib'
import { otpauthUrl, totpQrImageUrl } from '../../totp'
import { ConnectButton } from './HomeView'

function Fact({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="fact-row" style={{ marginTop: 6 }}>
      <span className="fine dim">{label}</span>
      <div>{children}</div>
    </div>
  )
}

export function SettingsView() {
  const { user, saved } = useStore()
  const [discord, setDiscord] = useState<{
    linked: boolean
    discordUsername?: string | null
  } | null>(null)
  const [setupOpen, setSetupOpen] = useState(false)
  const [secret, setSecret] = useState<string | null>(null)
  const [verifyCode, setVerifyCode] = useState('')
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    if (!user) return
    let cancelled = false
    void fetch(`/api/discord?action=status&keepclipUserId=${encodeURIComponent(user.id)}`)
      .then((r) => r.json())
      .then((j) => {
        if (cancelled) return
        setDiscord({
          linked: !!j.linked,
          discordUsername: j.discordUsername || null,
        })
      })
      .catch(() => {
        if (!cancelled) setDiscord({ linked: false })
      })
    return () => {
      cancelled = true
    }
  }, [user?.id])

  if (!user) return null
  const t = user.tiktok
  const totalMB = saved.reduce((n, v) => n + (v.sizeMB || 0), 0)
  const accountLabel = user.displayName || user.email || 'You'

  const startSetup = () => {
    const s = actions.beginTotpSetup()
    if (!s) {
      toast('Log in first')
      return
    }
    setSecret(s)
    setSetupOpen(true)
    setVerifyCode('')
  }

  const cancelSetup = () => {
    setSetupOpen(false)
    setSecret(null)
    setVerifyCode('')
  }

  return (
    <section className="view rise">
      <p className="kicker">Settings · Cloud 1</p>
      <h1 className="view-title">Account</h1>

      <div className="panel" style={{ marginBottom: 16, padding: 16 }}>
        <h2 style={{ margin: 0 }}>Your clouds</h2>
        <p className="muted" style={{ marginTop: 8 }}>
          Front of account: <strong>{accountLabel}</strong>. Keepclip ID stays private. Two clouds — no public
          random cloud codes.
        </p>
        <div style={{ display: 'grid', gap: 10, marginTop: 14 }}>
          <div
            style={{
              padding: 12,
              borderRadius: 12,
              border: '1.5px solid var(--rule)',
              background: 'var(--card)',
            }}
          >
            <strong>
              {accountLabel} · Cloud 1
            </strong>
            <div className="fine dim">Main · TikTok / Instagram / Threads</div>
          </div>
          <a
            href="/yt-dashboard"
            style={{
              padding: 12,
              borderRadius: 12,
              border: '1.5px solid var(--rule)',
              textDecoration: 'none',
              color: 'inherit',
              display: 'block',
            }}
          >
            <strong>
              {accountLabel} · Cloud 2
            </strong>
            <div className="fine dim">Second · YouTube & friends — switch →</div>
          </a>
        </div>
        <a className="btn btn-ink" style={{ marginTop: 14 }} href="/yt-dashboard">
          Open Cloud 2
        </a>
      </div>

      <div className="settings-grid">
        <div className="panel" style={{ overflow: 'visible', minWidth: 0, maxWidth: '100%' }}>
          <h2>Keepclip account</h2>
          <div style={{ marginTop: 8, minWidth: 0, maxWidth: '100%' }}>
            <Fact label="Name">{user.displayName}</Fact>
            <Fact label="Email">{user.email ?? <span className="dim">Not set</span>}</Fact>
            <Fact label="Signs in with">{user.signInMethod === 'tiktok' ? 'TikTok' : 'Email & password'}</Fact>
            <Fact label="Member since">{fmtDate(user.createdAt)}</Fact>
            <Fact label="Cloud 1 library">
              {saved.length} items · {totalMB.toFixed(1)} MB
            </Fact>
          </div>
        </div>

        <div className="panel" style={{ overflow: 'visible', minWidth: 0, maxWidth: '100%' }}>
          <h2>TikTok</h2>
          {t ? (
            <>
              <div className="mini-profile">
                <Avatar name={t.name || t.username} hue={t.avatarHue} size={52} />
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
              <p className="muted">TikTok Connect is locked. Use public links in #link.</p>
              <ConnectButton />
            </div>
          )}
        </div>
      </div>

      <div className="panel" style={{ marginTop: 16 }}>
        <div
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            gap: 12,
            flexWrap: 'wrap',
          }}
        >
          <h2 style={{ margin: 0 }}>Discord</h2>
          <span className={`badge ${discord?.linked ? '' : 'badge-warn'}`}>
            {discord === null ? '…' : discord.linked ? 'Connected' : 'Not connected'}
          </span>
        </div>
        <p className="muted" style={{ marginTop: 8 }}>
          Link Discord with <code className="mono">/keepclip connect</code>, then claim on the website.
        </p>
        {discord?.linked ? (
          <Fact label="Discord">{discord.discordUsername || 'Linked'}</Fact>
        ) : (
          <a className="btn btn-ghost" href="/discord#connect">
            Connect Discord
          </a>
        )}
      </div>

      <div className="panel" style={{ marginTop: 16 }}>
        <h2>Authenticator (optional)</h2>
        <p className="muted">Extra sign-in protection with an authenticator app.</p>
        {user.totpEnabled ? (
          <p className="fine">Authenticator is on for this account.</p>
        ) : (
          <button type="button" className="btn btn-ink" onClick={startSetup}>
            Set up authenticator
          </button>
        )}
      </div>

      <div style={{ marginTop: 24 }}>
        <button
          type="button"
          className="btn btn-ghost"
          onClick={() => {
            actions.logout()
            try {
              sessionStorage.removeItem('kc_next')
              sessionStorage.removeItem('kc_cloud2_ok')
              sessionStorage.removeItem('kc.redirecting')
            } catch {}
            location.href = '/start#signin'
          }}
        >
          <IconLogout /> Sign out
        </button>
      </div>

      {setupOpen && secret && (
        <Modal title="Authenticator setup" onClose={cancelSetup}>
          <p className="muted">Scan with your authenticator app, then enter the 6-digit code.</p>
          <img
            alt="TOTP QR"
            src={totpQrImageUrl(otpauthUrl(secret, accountLabel))}
            style={{ width: 180, height: 180, margin: '12px 0' }}
          />
          <form
            onSubmit={async (e: FormEvent) => {
              e.preventDefault()
              setBusy(true)
              try {
                const ok = await actions.confirmTotp(verifyCode)
                if (!ok) {
                  toast('Invalid code')
                  return
                }
                toast('Authenticator connected')
                cancelSetup()
              } finally {
                setBusy(false)
              }
            }}
          >
            <input
              value={verifyCode}
              onChange={(e) => setVerifyCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
              placeholder="000000"
              inputMode="numeric"
              style={{ width: '100%', padding: 12, borderRadius: 12, marginBottom: 10 }}
            />
            <div style={{ display: 'flex', gap: 8 }}>
              <button type="submit" className="btn btn-ink" disabled={busy || verifyCode.length !== 6}>
                Verify
              </button>
              <button type="button" className="btn btn-ghost" onClick={cancelSetup}>
                Cancel
              </button>
            </div>
          </form>
        </Modal>
      )}
    </section>
  )
}
