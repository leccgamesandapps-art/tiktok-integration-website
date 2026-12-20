import { useStore } from '../../lib'
import { Avatar } from '../../components/Brand'
import { CloudBadge, CloudSwitchNav } from '../../components/CloudBadge'
import { VERSION_LABEL } from '../../version'

function hueFrom(name: string): number {
  let h = 0
  for (let i = 0; i < name.length; i++) h = (h * 31 + name.charCodeAt(i)) >>> 0
  return h % 360
}

export function HomeView() {
  const { user, saved } = useStore()
  if (!user) return null
  const label = user.displayName || user.email || 'You'
  const count = saved?.length ?? 0

  return (
    <section className="view home-view official-dash-home">
      <header className="view-head">
        <div>
          <p className="kicker">Cloud 1 · Main</p>
          <h1 className="view-title">Welcome back</h1>
          <p className="muted home-sub">
            Signed in as <strong>{label}</strong>. Archive public TikTok, Instagram, and Threads here. YouTube &
            friends are on <a href="/yt-dashboard">Cloud 2</a>.
          </p>
          <p className="fine dim">{VERSION_LABEL}</p>
        </div>
        <Avatar name={label} hue={hueFrom(label)} size={52} />
      </header>

      <CloudSwitchNav active={1} />
      <CloudBadge server={1} accountName={label} />

      <div className="home-stats">
        <div className="home-stat">
          <span className="label">Saved</span>
          <span className="value">{count}</span>
          <span className="hint">{label} · Cloud 1</span>
        </div>
        <div className="home-stat">
          <span className="label">Sources</span>
          <span className="value" style={{ fontSize: '1.15rem' }}>
            TT · IG · TH
          </span>
          <span className="hint">Link tab</span>
        </div>
        <div className="home-stat">
          <span className="label">Discord</span>
          <span className="value" style={{ fontSize: '1.15rem' }}>
            Share
          </span>
          <span className="hint">YourCode</span>
        </div>
      </div>

      <div className="connect-card glass">
        <h2>Save a public link</h2>
        <p className="muted">
          Paste TikTok, Instagram, or Threads in <a href="#link">#link</a>. Switch clouds anytime from{' '}
          <a href="#settings">Settings</a> or the Cloud 1 / Cloud 2 control above.
        </p>
        <div className="quick-links">
          <a className="btn btn-accent" href="#link">
            Open Link
          </a>
          <a className="btn btn-ghost" href="#saved">
            Open Saved
          </a>
          <a className="btn btn-ghost" href="/yt-dashboard">
            Cloud 2
          </a>
          <a className="btn btn-ghost" href="#settings">
            Settings
          </a>
        </div>
      </div>
    </section>
  )
}

export function ConnectButton() {
  return (
    <button type="button" className="btn btn-tiktok btn-lg" disabled title="Locked">
      TikTok Connect locked
    </button>
  )
}
