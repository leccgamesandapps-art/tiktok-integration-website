import { useEffect, useState } from 'react'
import { useStore } from '../../lib'
import { Avatar } from '../../components/Brand'
import { CloudBadge, CloudSwitchNav } from '../../components/CloudBadge'
import { ensureCloudIdentity, type CloudUser } from '../../cloudIds'
import { VERSION_LABEL } from '../../version'

function hueFrom(name: string): number {
  let h = 0
  for (let i = 0; i < name.length; i++) h = (h * 31 + name.charCodeAt(i)) >>> 0
  return h % 360
}

export function HomeView() {
  const { user, saved } = useStore()
  const [cloud, setCloud] = useState<CloudUser | null>(null)

  useEffect(() => {
    if (!user?.id) return
    void ensureCloudIdentity({
      userId: user.id,
      displayName: user.displayName || user.email,
      email: user.email,
    }).then(setCloud)
  }, [user?.id])

  if (!user) return null
  const label = user.displayName || user.email || 'U'
  const count = saved?.length ?? 0

  return (
    <section className="view home-view official-dash-home">
      <header className="view-head">
        <div>
          <p className="kicker">Main Cloud · Server 1</p>
          <h1 className="view-title">Welcome back</h1>
          <p className="muted home-sub">
            Archive public <strong>TikTok</strong>, <strong>Instagram</strong>, and <strong>Threads</strong> here.
            YouTube and friends chat are on <a href="/yt-dashboard">Second Cloud</a>.
          </p>
          <p className="fine dim">{VERSION_LABEL}</p>
        </div>
        <Avatar name={label} hue={hueFrom(label)} size={52} />
      </header>

      <CloudSwitchNav active={1} />
      <CloudBadge server={1} cloudId={cloud?.cloudId_s1} userId={user.id} />

      <div className="home-stats">
        <div className="home-stat">
          <span className="label">Saved</span>
          <span className="value">{count}</span>
          <span className="hint">Main Cloud items</span>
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
          Paste a TikTok, Instagram, or Threads URL in <a href="#link">#link</a>. Preview media, then save into
          Main Cloud. Link Discord under Settings for <code className="mono">/keepclip share</code>.
        </p>
        <div className="quick-links">
          <a className="btn btn-accent" href="#link">
            Open Link
          </a>
          <a className="btn btn-ghost" href="#saved">
            Open Saved
          </a>
          <a className="btn btn-ghost" href="/yt-dashboard">
            Second Cloud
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
