import { useState } from 'react'
import { Avatar } from '../../components/Brand'
import { IconArrow, IconNote } from '../../components/Icons'
import { Poster } from '../../components/Poster'
import { fmtCount, fmtDate, savedHash, useStore } from '../../lib'

export function HomeView() {
  const { user, saved } = useStore()
  if (!user) return null
  const t = user.tiktok
  const totalMB = saved.reduce((n, v) => n + (v.sizeMB || 0), 0)
  const firstName = user.displayName.split(' ')[0] || user.displayName

  if (!t) {
    return (
      <section className="view rise">
        <div className="home-hero">
          <p className="kicker">Home</p>
          <h1 className="view-title">Hi, {firstName}.</h1>
          <p className="home-sub">
            Your private cloud is ready. Save any TikTok link now — connect TikTok when you want profile details here.
          </p>
        </div>

        <div className="home-stats">
          <div className="home-stat">
            <span className="label">In cloud</span>
            <span className="value">{saved.length}</span>
            <span className="hint">{totalMB.toFixed(1)} MB stored</span>
          </div>
          <div className="home-stat">
            <span className="label">Account</span>
            <span className="value" style={{ fontSize: '1.15rem' }}>
              Email
            </span>
            <span className="hint">TikTok optional</span>
          </div>
        </div>

        <div className="connect-card glass">
          <span className="consent-ico">
            <IconNote size={26} />
          </span>
          <h2>Connect your TikTok</h2>
          <p className="muted">
            Profile, bio, and stats show up here after you connect. Saving links already works without it.
          </p>
          <ConnectButton />
        </div>

        {saved.length > 0 && (
          <>
            <div className="row-head">
              <h2>Recently saved</h2>
              <a href="#saved" className="textlink">
                Open library <IconArrow size={14} />
              </a>
            </div>
            <div className="recent">
              {saved.slice(0, 4).map((v) => (
                <a key={v.videoId} className="recent-item" href={`#${savedHash(v)}`}>
                  <Poster {...v} removed={v.sourceRemoved} compact />
                  <p>{v.caption}</p>
                  <span className="mono dim">saved {fmtDate(v.savedAt)}</span>
                </a>
              ))}
            </div>
          </>
        )}
      </section>
    )
  }

  return (
    <section className="view rise">
      <p className="kicker">Home · account</p>
      <div className="profile">
        <Avatar name={t.name} hue={t.avatarHue} size={104} />
        <div className="profile-text">
          <p className="mono accent">@{t.username}</p>
          <h1 className="view-title">{t.name}</h1>
          {t.bio && <p className="profile-bio">{t.bio}</p>}
          <dl className="stats">
            <div>
              <dt>Followers</dt>
              <dd>{fmtCount(t.followers)}</dd>
            </div>
            <div>
              <dt>Following</dt>
              <dd>{fmtCount(t.following)}</dd>
            </div>
            <div>
              <dt>Likes</dt>
              <dd>{fmtCount(t.likes)}</dd>
            </div>
            <div>
              <dt>In cloud</dt>
              <dd>{saved.length}</dd>
            </div>
          </dl>
        </div>
      </div>

      <div className="row-head">
        <h2>Recently saved</h2>
        <a href="#saved" className="textlink">
          Open cloud library <IconArrow size={14} />
        </a>
      </div>
      {saved.length ? (
        <div className="recent">
          {saved.slice(0, 4).map((v) => (
            <a key={v.videoId} className="recent-item" href={`#${savedHash(v)}`}>
              <Poster {...v} removed={v.sourceRemoved} compact />
              <p>{v.caption}</p>
              <span className="mono dim">saved {fmtDate(v.savedAt)}</span>
            </a>
          ))}
        </div>
      ) : (
        <div className="empty">
          <p>No videos in your cloud yet.</p>
          <a className="btn btn-ink" href="#link">
            Save your first link
          </a>
        </div>
      )}
    </section>
  )
}

export function ConnectButton() {
  const [busy, setBusy] = useState(false)
  return (
    <button
      className="btn btn-tiktok btn-lg"
      disabled={busy}
      onClick={() => {
        setBusy(true)
        location.href = '/api/auth/tiktok?mode=connect'
      }}
    >
      {busy ? (
        <>
          <span className="spinner" /> Waiting for TikTok…
        </>
      ) : (
        <>
          <IconNote /> Connect to TikTok
        </>
      )}
    </button>
  )
}
