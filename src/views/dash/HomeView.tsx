import { useStore } from '../../lib'
import { Avatar } from '../../components/Brand'

function hueFrom(name: string): number {
  let h = 0
  for (let i = 0; i < name.length; i++) h = (h * 31 + name.charCodeAt(i)) >>> 0
  return h % 360
}

export function HomeView() {
  const { user } = useStore()
  if (!user) return null
  const t = user.tiktok
  const label = user.displayName || user.email || 'U'

  return (
    <section className="view home-view">
      <header className="view-head">
        <div>
          <p className="kicker">Private cloud</p>
          <h1 className="view-title">Welcome back</h1>
          <p className="muted">
            Your private cloud is ready. Paste TikTok / Instagram / Threads links in #link to save. TikTok
            Connect (OAuth) is locked in V1 A1.4 — use Discord instead.
          </p>
        </div>
        <Avatar name={label} hue={hueFrom(label)} size={48} />
      </header>

      {t ? (
        <div className="profile-card glass">
          <div className="profile-row">
            <Avatar
              name={t.displayName || t.username || t.name || 'TT'}
              hue={typeof t.avatarHue === 'number' ? t.avatarHue : hueFrom(t.username || 'tt')}
              size={56}
            />
            <div>
              <strong>{t.displayName || t.name || t.username}</strong>
              <p className="fine dim">@{t.username}</p>
              <span className="hint">TikTok profile (legacy)</span>
            </div>
          </div>
          {t.bio ? <p className="muted">{t.bio}</p> : null}
        </div>
      ) : (
        <div className="connect-card glass">
          <h2>Connect your TikTok</h2>
          <p className="muted">
            TikTok Connect is locked in V1 A1.4 (connection issues). Saving public post links still works from
            #link. Link Discord under Settings.
          </p>
          <ConnectButton />
        </div>
      )}

      <div className="quick-links">
        <a className="btn btn-accent" href="#link">
          Save a link
        </a>
        <a className="btn btn-ghost" href="#saved">
          Open Saved
        </a>
        <a className="btn btn-ghost" href="/discord">
          Discord bot
        </a>
      </div>
    </section>
  )
}

export function ConnectButton() {
  return (
    <button type="button" className="btn btn-tiktok btn-lg" disabled title="Locked in V1 A1.4">
      TikTok Connect locked (V1 A1.4)
    </button>
  )
}
