import { fmtDuration } from '../lib'

type PosterProps = {
  caption?: string
  username?: string
  hue?: number
  duration?: number
  removed?: boolean
  compact?: boolean
  playUrl?: string
  permanentPlayUrl?: string
  coverUrl?: string
  permanentCoverUrl?: string
  images?: string[]
  mediaType?: string
}

/** Real media poster: video player when playable, else cover/image, else gradient. */
export function Poster({
  caption = '',
  username = '',
  hue = 280,
  duration = 0,
  removed,
  compact,
  playUrl,
  permanentPlayUrl,
  coverUrl,
  permanentCoverUrl,
  images,
}: PosterProps) {
  const videoSrc =
    (permanentPlayUrl && /^https?:\/\//i.test(permanentPlayUrl) ? permanentPlayUrl : undefined) ||
    (playUrl && /^https?:\/\//i.test(playUrl) && !playUrl.startsWith('blob:') ? playUrl : undefined)

  const thumb =
    (permanentCoverUrl && /^https?:\/\//i.test(permanentCoverUrl) ? permanentCoverUrl : undefined) ||
    (coverUrl && /^https?:\/\//i.test(coverUrl) && !coverUrl.startsWith('blob:') ? coverUrl : undefined) ||
    (images && images.find((u) => u && /^https?:\/\//i.test(u)))

  if (videoSrc && !compact) {
    return (
      <div className={`poster poster-media ${compact ? 'poster-compact' : ''}`}>
        <video
          src={videoSrc}
          controls
          playsInline
          preload="metadata"
          poster={thumb || undefined}
          style={{
            width: '100%',
            display: 'block',
            borderRadius: 12,
            background: '#000',
            maxHeight: 480,
          }}
        />
        {removed && <span className="poster-stamp">Removed from source · kept here</span>}
        <div className="poster-text" style={{ marginTop: 8 }}>
          <span className="poster-user">@{username}</span>
          {caption ? <p className="fine">{caption.slice(0, 120)}</p> : null}
        </div>
      </div>
    )
  }

  if (thumb) {
    return (
      <div className={`poster poster-media ${compact ? 'poster-compact' : ''}`}>
        <img
          src={thumb}
          alt=""
          style={{
            width: '100%',
            display: 'block',
            borderRadius: compact ? 8 : 12,
            objectFit: 'cover',
            maxHeight: compact ? 120 : 480,
            background: '#111',
          }}
        />
        {duration > 0 && <span className="poster-time">{fmtDuration(duration)}</span>}
        {removed && <span className="poster-stamp">Removed from source · kept here</span>}
        {!compact && (
          <div className="poster-text" style={{ marginTop: 8 }}>
            <span className="poster-user">@{username}</span>
            {caption ? <p className="fine">{caption.slice(0, 120)}</p> : null}
          </div>
        )}
      </div>
    )
  }

  return (
    <div
      className={`poster ${compact ? 'poster-compact' : ''}`}
      style={{
        background: `radial-gradient(120% 80% at 20% 10%, hsl(${hue} 70% 62% / .95), transparent 60%), radial-gradient(90% 70% at 90% 90%, hsl(${(hue + 50) % 360} 55% 38%), transparent 70%), hsl(${(hue + 20) % 360} 30% 18%)`,
      }}
    >
      <span className="poster-time">{fmtDuration(duration)}</span>
      {removed && <span className="poster-stamp">Removed from source · kept here</span>}
      <div className="poster-text">
        <span className="poster-user">@{username}</span>
        {!compact && <p>{caption}</p>}
      </div>
    </div>
  )
}
