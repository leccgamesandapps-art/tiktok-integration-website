import { useEffect, useState, type FormEvent } from 'react'
import { IconArchive, IconBack, IconBookmark, IconCheck, IconExternal } from '../../components/Icons'
import { Poster } from '../../components/Poster'
import { toast } from '../../components/Toast'
import { isImagePost, lookupTikTokVideo, parseTikTokLink, type TikTokVideo } from '../../fixtures'
import { actions, fmtCount, fmtDateTime, go, openTikTok, savedHash, useStore } from '../../lib'

const PENDING_KEY = 'keepclip.pendingLink'
const PREVIEW_KEY = 'keepclip.previewVideo'

const EXAMPLES = [
  'https://www.tiktok.com/@kestrel.field/video/7312200398817460522',
  'https://www.tiktok.com/@theo.restores/video/7301948822150432042',
]

export function LinkView() {
  const [value, setValue] = useState('')
  const [err, setErr] = useState('')

  const submit = (e: FormEvent) => {
    e.preventDefault()
    const p = parseTikTokLink(value)
    if (!p.ok) return setErr(p.reason)
    sessionStorage.setItem(PENDING_KEY, p.link)
    go('link_tiktoklink')
  }

  return (
    <section className="view rise">
      <div className="link-hero">
        <p className="kicker">Link</p>
        <h1 className="view-title">Paste a TikTok link</h1>
        <p className="muted">
          From TikTok: Share → Copy link. Works for <strong>videos</strong> and <strong>photo posts</strong>. Each link
          becomes its own cloud entry.
        </p>
      </div>

      <div className="link-steps">
        <div className="link-step">
          <span className="n">01</span>
          <strong>Copy link</strong>
          <span>Open the TikTok post → Share → Copy link</span>
        </div>
        <div className="link-step">
          <span className="n">02</span>
          <strong>Paste here</strong>
          <span>Video or photo carousel — both work</span>
        </div>
        <div className="link-step">
          <span className="n">03</span>
          <strong>Save to cloud</strong>
          <span>Stored on your account, any device</span>
        </div>
      </div>

      <form className={`linkbar ${err ? 'has-error' : ''}`} onSubmit={submit}>
        <input
          autoFocus
          value={value}
          onChange={(e) => {
            setValue(e.target.value)
            setErr('')
          }}
          placeholder="https://www.tiktok.com/@creator/video/… or /photo/…"
          aria-label="TikTok link"
          inputMode="url"
        />
        <button type="submit" className="btn btn-accent">
          Enter
        </button>
      </form>
      {err && <p className="field-error">{err}</p>}

      <div className="examples">
        <span className="mono dim">Try one:</span>
        {EXAMPLES.map((ex) => (
          <button key={ex} type="button" className="chip mono" onClick={() => setValue(ex)}>
            {ex.replace('https://www.tiktok.com/', '')}
          </button>
        ))}
      </div>
    </section>
  )
}

export function LinkResultView({ link: linkFromHash }: { link: string }) {
  const { saved } = useStore()
  const [video, setVideo] = useState<TikTokVideo | null>(null)
  const [err, setErr] = useState('')
  const [imgIndex, setImgIndex] = useState(0)

  useEffect(() => {
    let cancelled = false
    const fromStore = sessionStorage.getItem(PENDING_KEY)
    let link = fromStore || ''
    if (!link && linkFromHash && linkFromHash !== 'tiktoklink') {
      try {
        link = decodeURIComponent(linkFromHash)
      } catch {
        link = linkFromHash
      }
    }
    if (!link) {
      setErr('No TikTok link found. Paste a link first.')
      return
    }
    setVideo(null)
    setErr('')
    setImgIndex(0)
    lookupTikTokVideo(link)
      .then((v) => {
        if (cancelled) return
        setVideo(v)
        sessionStorage.setItem(PREVIEW_KEY, JSON.stringify(v))
      })
      .catch((e: Error) => {
        if (!cancelled) setErr(e.message || 'Could not load this TikTok link.')
      })
    return () => {
      cancelled = true
    }
  }, [linkFromHash])

  const isSaved = video ? saved.find((s) => s.videoId === video.videoId) : undefined
  const images = video?.images || []
  const photo = video ? isImagePost(video) : false

  return (
    <section className="view rise">
      <a className="back" href="#link">
        <IconBack size={16} /> New link
      </a>
      <p className="kicker">TikTok details</p>
      <h1 className="view-title" style={{ maxWidth: '18ch' }}>
        {video ? (photo ? 'Photo post' : 'Video') : 'Loading…'}
      </h1>

      {err ? (
        <div className="empty">
          <p>{err}</p>
          <a className="btn btn-ink" href="#link">
            Try another link
          </a>
        </div>
      ) : !video ? (
        <div className="detail">
          <div className="skel skel-poster" />
          <div className="detail-info">
            <div className="skel skel-line w60" />
            <div className="skel skel-line w90" />
            <div className="skel skel-line w40" />
          </div>
        </div>
      ) : (
        <div className="detail">
          {photo && images.length > 0 ? (
            <div className="player is-playing">
              <img
                src={images[imgIndex] || video.coverUrl}
                alt={`Photo ${imgIndex + 1} of ${images.length}`}
              />
              {images.length > 1 && (
                <div className="actions" style={{ marginTop: 10, justifyContent: 'center' }}>
                  <button
                    type="button"
                    className="btn btn-sm btn-ghost"
                    disabled={imgIndex === 0}
                    onClick={() => setImgIndex((i) => Math.max(0, i - 1))}
                  >
                    Prev
                  </button>
                  <span className="mono dim">
                    {imgIndex + 1} / {images.length}
                  </span>
                  <button
                    type="button"
                    className="btn btn-sm btn-ghost"
                    disabled={imgIndex >= images.length - 1}
                    onClick={() => setImgIndex((i) => Math.min(images.length - 1, i + 1))}
                  >
                    Next
                  </button>
                </div>
              )}
            </div>
          ) : (
            <Poster {...video} />
          )}
          <div className="detail-info">
            <dl className="facts">
              <div>
                <dt>Type</dt>
                <dd>{photo ? `Photos · ${images.length}` : 'Video'}</dd>
              </div>
              <div>
                <dt>Caption</dt>
                <dd className="caption">{video.caption}</dd>
              </div>
              <div>
                <dt>Username</dt>
                <dd>
                  @{video.username} <span className="dim">· {video.authorName}</span>
                </dd>
              </div>
              <div>
                <dt>Published</dt>
                <dd>{fmtDateTime(video.publishedAt)}</dd>
              </div>
              <div>
                <dt>Views</dt>
                <dd>{fmtCount(video.views)}</dd>
              </div>
            </dl>
            <div className="actions">
              {isSaved ? (
                <a className="btn btn-ink" href={`#${savedHash(isSaved)}`}>
                  <IconCheck /> Saved
                </a>
              ) : (
                <button
                  type="button"
                  className="btn btn-accent"
                  onClick={() => {
                    actions.save(video)
                    toast(photo ? 'Photos saved to your cloud' : 'Saved to your Keepclip cloud')
                  }}
                >
                  <IconBookmark /> Save to cloud
                </button>
              )}
              <button type="button" className="btn btn-ghost" onClick={() => openTikTok(video.link)}>
                <IconExternal /> View on TikTok
              </button>
            </div>
            {isSaved && (
              <a className="textlink" href="#saved">
                <IconArchive size={14} /> Go to all saved
              </a>
            )}
          </div>
        </div>
      )}
    </section>
  )
}
