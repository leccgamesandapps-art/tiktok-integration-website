import { useEffect, useMemo, useState } from 'react'
import { Logo } from '../components/Brand'
import { Modal } from '../components/Modal'
import { toast } from '../components/Toast'
import { actions, useStore } from '../lib'
import type { TikTokVideo } from '../fixtures'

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

/** Resolve share code from path, query, or hash — no account needed to view. */
function resolveShareCode(): string {
  const parts = location.pathname.split('/').filter(Boolean)
  // /share/CODE or /s/CODE
  if ((parts[0] === 'share' || parts[0] === 's') && parts[1] && parts[1] !== 'code') {
    return parts[1].toLowerCase().replace(/[^a-z0-9]/g, '')
  }
  const q = new URLSearchParams(location.search).get('code')
  if (q) return q.toLowerCase().replace(/[^a-z0-9]/g, '')
  // /share#CODE or /share/code#CODE
  const hash = location.hash.replace(/^#/, '').trim()
  if (hash && !hash.includes('=')) return hash.toLowerCase().replace(/[^a-z0-9]/g, '')
  const hashCode = new URLSearchParams(hash).get('sharecode') || new URLSearchParams(hash).get('code')
  if (hashCode) return hashCode.toLowerCase().replace(/[^a-z0-9]/g, '')
  return ''
}

export function SharePage() {
  const { user, saved } = useStore()
  const code = useMemo(() => resolveShareCode(), [])
  const [share, setShare] = useState<SharePayload | null>(null)
  const [err, setErr] = useState('')
  const [loading, setLoading] = useState(true)
  const [idx, setIdx] = useState(0)
  const [authOpen, setAuthOpen] = useState(false)

  useEffect(() => {
    if (!code) {
      setErr('Missing share code in the link')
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
  const alreadySaved = !!(user && share?.videoId && saved.some((s) => s.videoId === share.videoId))

  const publicLink =
    typeof location !== 'undefined'
      ? `${location.origin}/share.html?code=${encodeURIComponent(code || share?.shareCode || '')}`
      : ''

  const saveToAccount = () => {
    if (!user) {
      setAuthOpen(true)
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
    const item: TikTokVideo = {
      videoId: share.videoId,
      caption: share.caption || 'Shared on Keepclip',
      username: share.username || 'user',
      authorName: share.authorName || share.username || 'user',
      publishedAt: new Date().toISOString(),
      views: 0,
      duration: play && !images.length ? 1 : 0,
      link: share.link || publicLink,
      coverUrl: cover || '',
      playUrl: play,
      downloadUrl: play,
      hue: 280,
      images: images.length ? images : undefined,
      mediaType: isLib ? 'library' : 'video',
      platform: (share.platform as TikTokVideo['platform']) || undefined,
      permanentPlayUrl: share.permanentPlayUrl || play,
      permanentCoverUrl: share.permanentCoverUrl || cover,
    }
    actions.save(item)
    toast('Saved to your library')
    location.href = '/dashboard#saved'
  }

  const copyLink = () => {
    void navigator.clipboard.writeText(publicLink || location.href)
    toast('Share link copied')
  }

  return (
    <div className="page" style={{ maxWidth: 520, margin: '0 auto', padding: '28px 18px 64px' }}>
      <div className="grain" aria-hidden />
      <Logo href="/" />
      <p className="kicker" style={{ marginTop: 28 }}>
        Public share
      </p>
      <h1 className="view-title">View share</h1>
      <p className="muted fine">No account needed to view. Sign in only to save to your library.</p>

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
              <p className="fine mono dim">sharecode · {share.shareCode}</p>
            </div>
          </div>

          <div className="actions" style={{ marginTop: 16, flexWrap: 'wrap' }}>
            <button type="button" className="btn btn-ink" onClick={saveToAccount}>
              {alreadySaved ? 'Open in Saved' : 'Save to #saved'}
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

      <a className="back" href="/" style={{ marginTop: 28 }}>
        ← Keepclip home
      </a>

      <Modal open={authOpen} onClose={() => setAuthOpen(false)} title="Sign in to save">
        <p className="muted">
          Viewing is free for everyone. To put this in your <strong>#saved</strong> library, log in or create a Keepclip
          account.
        </p>
        <div className="actions" style={{ marginTop: 16, flexDirection: 'column', gap: 10 }}>
          <a className="btn btn-ink btn-block" href="/start.html#signin">
            Log in
          </a>
          <a className="btn btn-ghost btn-block" href="/start.html#signup">
            Register
          </a>
          <button type="button" className="btn btn-sm btn-ghost btn-block" onClick={() => setAuthOpen(false)}>
            Keep viewing without account
          </button>
        </div>
      </Modal>
    </div>
  )
}
