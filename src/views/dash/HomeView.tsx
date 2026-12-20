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
  const { user } = useStore()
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
  const t = user.tiktok
  const label = user.displayName || user.email || 'U'

  return (
    <section className="view home-view">
      <header className="view-head">
        <div>
          <p className="kicker">Main Cloud · Server 1</p>
          <h1 className="view-title">Welcome back</h1>
          <p className="muted">
            TikTok, Instagram &amp; Threads live here. YouTube &amp; friends chat are on{' '}
            <a href="/yt-dashboard">Second Cloud</a>.
          </p>
          <p className="fine dim">{VERSION_LABEL}</p>
        </div>
        <Avatar name={label} hue={hueFrom(label)} size={48} />
      </header>

      <CloudSwitchNav active={1} />

      <CloudBadge server={1} cloudId={cloud?.cloudId_s1} userId={user.id} />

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
          <h2>Save public links</h2>
          <p className="muted">
            TikTok Connect OAuth is locked. Paste public TikTok / Instagram / Threads links in{' '}
            <a href="#link">#link</a>. Link Discord under Settings.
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
        <a className="btn btn-ghost" href="/yt-dashboard">
          Second Cloud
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
    <button type="button" className="btn btn-tiktok btn-lg" disabled title="Locked in A1.0.5">
      TikTok Connect locked
    </button>
  )
}
