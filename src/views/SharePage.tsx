import { useEffect, useMemo, useState } from 'react'
import { Logo } from '../components/Brand'
import { toast } from '../components/Toast'
import { actions, useStore, type SavedVideo } from '../lib'

type SharePayload = {
  shareCode: string
  ownerId?: string
  videoId?: string
  caption?: string
  username?: string
  authorName?: string
  mediaType?: string
  platform?: string
  images?: string[]
  playUrl?: string
  coverUrl?: string
  permanentPlayUrl?: string
  permanentCoverUrl?: string
  link?: string
  yourCode?: string
  ownerDisplayName?: string
  ownerDiscordUsername?: string
}

function shareCodeFromPath(): string {
  const parts = location.pathname.split('/').filter(Boolean)
  // /share/CODE
  if (parts[0] === 'share' && parts[1]) return parts[1].toLowerCase()
  const q = new URLSearchParams(location.search).get('code')
  return (q || '').toLowerCase()
}

export function SharePage() {
  const { user, saved } = useStore()
  const code = useMemo(() => shareCodeFromPath(), [])
  const [share, setShare] = useState<SharePayload | null>(null)
  const [err, setErr] = useState('')
  const [loading, setLoading] = useState(true)
  const [idx, setIdx] = useState(0)

  useEffect(() => {
    if (!code) {
      setErr('Missing share code')
      setLoading(false)
      return
    }
    let cancelled = false
    fetch(`/api/share?action=public&code=${encodeURIComponent(code)}`)
      .then((r) => r.json())
      .then((j) => {
        if (cancelled) return
        if (!j?.ok || !j.share) {
          setErr(j?.error || 'Share not found')
          return
        }
        setShare(j.share as SharePayload)
      })
      .catch(() => {
        if (!cancelled) setErr('Could not load share')
      })
      .finally(() => {
        if (!cancelled) setLoading(false)
      })
    return () => {
      cancelled = true
    }
  }, [code])

  const images = share?.images?.filter(Boolean) || []
  const cover = share?.permanentCoverUrl || share?.coverUrl || images[0]
  const play = share?.permanentPlayUrl || share?.playUrl
  const isLib = share?.mediaType === 'library' || images.length > 0
  const alreadySaved = !!(share?.videoId && saved.some((s) => s.videoId === share.videoId))

  const saveToAccount = () => {
    if (!user) {
      location.href = `/start#signin?next=${encodeURIComponent(location.pathname)}`
      return
    }
    if (!share?.videoId) {
      toast('Nothing to save')
      return
    }
    if (alreadySaved) {
      toast('Already in your Saved')
      location.href = '/dashboard#saved'
      return
    }
    const item: SavedVideo = {
      videoId: share.videoId,
      caption: share.caption || 'Shared on Keepclip',
      username: share.username || 'user',
      authorName: share.authorName || share.username || 'user',
      mediaType: isLib ? 'library' : 'video',
      platform: (share.platform as SavedVideo['platform']) || 'tiktok',
      images: images.length ? images : undefined,
      playUrl: play,
      coverUrl: cover,
      permanentPlayUrl: share.permanentPlayUrl || play,
      permanentCoverUrl: share.permanentCoverUrl || cover,
      link: share.link || location.href,
      sizeMB: 0,
      savedAt: new Date().toISOString(),
      publishedAt: new Date().toISOString(),
      duration: play && !images.length ? 1 : 0,
      hue: 280,
      views: 0,
    }
    actions.saveVideo(item)
    toast('Saved to your library')
    location.href = '/dashboard#saved'
  }

  const copyLink = () => {
    void navigator.clipboard.writeText(location.href)
    toast('Share link copied')
  }

  return (
    <div className="page" style={{ maxWidth: 520, margin: '0 auto', padding: '28px 18px 64px' }}>
      <div className="grain" aria-hidden />
      <Logo href="/" />
      <p className="kicker" style={{ marginTop: 28 }}>
        Shared
      </p>
      <h1 className="view-title">View share</h1>

      {loading && <p className="muted">Loading…</p>}
      {err && !loading && (
        <div className="panel" style={{ marginTop: 16 }}>
          <p className="field-error">{err}</p>
          <a className="btn btn-ink" href="/" style={{ marginTop: 12 }}>
            Go home
          </a>
        </div>
      )}

      {share && !loading && (
        <>
          <div className="panel" style={{ marginTop: 16 }}>
            {isLib && images.length > 0 ? (
              <div>
                <img
                  src={images[idx] || cover}
                  alt=""
                  style={{ width: '100%', borderRadius: 12, display: 'block', background: '#111' }}
                />
                {images.length > 1 && (
                  <div className="actions" style={{ marginTop: 8, justifyContent: 'center' }}>
                    <button
                      type="button"
                      className="btn btn-sm btn-ghost"
                      onClick={() => setIdx((i) => (i - 1 + images.length) % images.length)}
                    >
                      Prev
                    </button>
                    <span className="fine mono">
                      {idx + 1} / {images.length}
                    </span>
                    <button
                      type="button"
                      className="btn btn-sm btn-ghost"
                      onClick={() => setIdx((i) => (i + 1) % images.length)}
                    >
                      Next
                    </button>
                  </div>
                )}
              </div>
            ) : play ? (
              <video
                src={play}
                controls
                playsInline
                poster={cover}
                style={{ width: '100%', borderRadius: 12, background: '#000' }}
              />
            ) : cover ? (
              <img src={cover} alt="" style={{ width: '100%', borderRadius: 12 }} />
            ) : null}

            <p style={{ marginTop: 14, whiteSpace: 'pre-wrap' }}>{share.caption || 'Shared clip'}</p>
            <p className="fine muted">
              @{share.username || 'unknown'}
              {share.platform ? ` · ${share.platform}` : ''}
              {isLib ? ` · Library · ${images.length || 1}` : ' · Video'}
            </p>

            <div style={{ marginTop: 12, fontSize: '0.85rem' }}>
              {share.yourCode && (
                <p>
                  <span className="dim">Permanent YourCode · </span>
                  <code className="mono">{share.yourCode}</code>
                </p>
              )}
              <p>
                <span className="dim">Owner Keepclip · </span>
                <strong>{share.ownerDisplayName || share.authorName || share.username || '—'}</strong>
              </p>
              {share.ownerDiscordUsername && (
                <p>
                  <span className="dim">Owner Discord · </span>
                  <strong>@{share.ownerDiscordUsername}</strong>
                </p>
              )}
              <p className="fine mono dim">share / {share.shareCode}</p>
            </div>
          </div>

          <div className="actions" style={{ marginTop: 16, flexWrap: 'wrap' }}>
            <button type="button" className="btn btn-ink" onClick={saveToAccount}>
              {alreadySaved ? 'Open in Saved' : user ? 'Save to #saved' : 'Sign in to save'}
            </button>
            <button type="button" className="btn btn-ghost" onClick={copyLink}>
              Share link
            </button>
            {share.link && (
              <a className="btn btn-ghost" href={share.link} target="_blank" rel="noopener noreferrer">
                Original post
              </a>
            )}
          </div>
        </>
      )}

      <a className="back" href="/dashboard#saved" style={{ marginTop: 28 }}>
        ← Keepclip
      </a>
    </div>
  )
}
