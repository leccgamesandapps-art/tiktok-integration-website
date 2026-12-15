import { useEffect, useMemo, useState } from 'react'
import { IconBack, IconDownload, IconExternal, IconPlay, IconTrash } from '../../components/Icons'
import { Modal } from '../../components/Modal'
import { ShareDialog } from '../../components/ShareDialog'
import { Poster } from '../../components/Poster'
import { toast } from '../../components/Toast'
import { isLibraryPost, linkKindLabel, platformLabel, platformOf, type Platform } from '../../fixtures'
import {
  actions,
  downloadVideo,
  fmtDate,
  fmtDateTime,
  go,
  openTikTok,
  resolvePlayableUrl,
  savedHash,
  useStore,
  type SavedVideo,
} from '../../lib'

type Sort = 'saved' | 'published'
type Category = 'all' | Platform

type GallerySlide =
  | { kind: 'image'; src: string; index: number }
  | { kind: 'video'; src: string }

function mediaProxy(src?: string, name = 'media.bin'): string | undefined {
  if (!src || !/^https?:\/\//i.test(src) || src.startsWith('blob:')) return undefined
  if (src.includes('blob.vercel-storage.com') || src.includes('public.blob.vercel-storage.com')) return src
  if (/cdninstagram|scontent|fbcdn|threads/i.test(src)) {
    return `/api/tiktok/download?src=${encodeURIComponent(src)}&name=${encodeURIComponent(name)}&inline=1`
  }
  return src
}

export function SavedView() {
  const { saved } = useStore()
  const [q, setQ] = useState('')
  const [sort, setSort] = useState<Sort>('saved')
  const [cat, setCat] = useState<Category>('all')
  const [toDelete, setToDelete] = useState<SavedVideo | null>(null)
  const [downloadPick, setDownloadPick] = useState<SavedVideo | null>(null)
  const [sharePick, setSharePick] = useState<SavedVideo | null>(null)

  const tiktokCount = saved.filter((v) => platformOf(v) === 'tiktok').length
  const igCount = saved.filter((v) => platformOf(v) === 'instagram').length
  const threadsCount = saved.filter((v) => platformOf(v) === 'threads').length

  const list = saved
    .filter((v) => (cat === 'all' ? true : platformOf(v) === cat))
    .filter((v) => `${v.caption} ${v.username} ${v.authorName}`.toLowerCase().includes(q.toLowerCase()))
    .sort((a, b) =>
      sort === 'saved' ? b.savedAt.localeCompare(a.savedAt) : b.publishedAt.localeCompare(a.publishedAt),
    )
  const totalMB = saved.reduce((n, v) => n + v.sizeMB, 0)
  const libCount = saved.filter((v) => isLibraryPost(v)).length

  return (
    <section className="view rise">
      <div className="saved-head">
        <p className="kicker">Saved</p>
        <h1 className="view-title">Your cloud library</h1>
        <div className="saved-meta">
          <span className="pill"><strong>{saved.length}</strong> items</span>
          <span className="pill"><strong>{tiktokCount}</strong> TikTok</span>
          <span className="pill"><strong>{igCount}</strong> Instagram</span>
          <span className="pill"><strong>{threadsCount}</strong> Threads</span>
          <span className="pill"><strong>{libCount}</strong> library</span>
          <span className="pill"><strong>{totalMB.toFixed(1)}</strong> MB</span>
        </div>
      </div>

      {saved.length > 0 && (
        <>
          <div className="seg" role="group" aria-label="Category" style={{ marginBottom: 12 }}>
            <button type="button" className={cat === 'all' ? 'on' : ''} onClick={() => setCat('all')}>All</button>
            <button type="button" className={cat === 'tiktok' ? 'on' : ''} onClick={() => setCat('tiktok')}>TikTok</button>
            <button type="button" className={cat === 'instagram' ? 'on' : ''} onClick={() => setCat('instagram')}>Instagram</button>
            <button type="button" className={cat === 'threads' ? 'on' : ''} onClick={() => setCat('threads')}>Threads</button>
          </div>
          <div className="toolbar">
            <input className="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search caption or @username" aria-label="Search saved" />
            <div className="seg" role="group" aria-label="Sort">
              <button type="button" className={sort === 'saved' ? 'on' : ''} onClick={() => setSort('saved')}>Date saved</button>
              <button type="button" className={sort === 'published' ? 'on' : ''} onClick={() => setSort('published')}>Date published</button>
            </div>
          </div>
        </>
      )}

      {saved.length === 0 ? (
        <div className="empty">
          <p>Nothing in your cloud yet. Paste a TikTok, Instagram, or Threads link to start.</p>
          <a className="btn btn-ink" href="#link">Add a link</a>
        </div>
      ) : list.length === 0 ? (
        <div className="empty">
          <p>No saves match{q ? ` “${q}”` : ''}{cat !== 'all' ? ` in ${platformLabel(cat)}` : ''}.</p>
        </div>
      ) : (
        <ul className="lib-list">
          {list.map((v) => {
            const lib = isLibraryPost(v)
            const imgCount = v.images?.length || 0
            const plat = platformOf(v)
            const thumb = mediaProxy(v.coverUrl || v.images?.[0], 'thumb.jpg') || v.coverUrl || v.images?.[0]
            return (
              <li key={v.videoId} className="lib-item">
                <a href={`#${savedHash(v)}`} className="lib-poster" aria-label={`Open ${v.caption}`}>
                  {lib && thumb ? (
                    <img src={thumb} alt="" />
                  ) : (
                    <Poster {...v} platform={plat} removed={v.sourceRemoved} compact />
                  )}
                  <span className="lib-play"><IconPlay size={20} /></span>
                </a>
                <div className="lib-body">
                  <span className="mono dim">
                    {plat === 'instagram' ? 'IG · ' : plat === 'threads' ? 'TH · ' : 'TT · '}
                    {lib
                      ? `Library · ${imgCount} photo${imgCount === 1 ? '' : 's'}${v.playUrl || v.permanentPlayUrl ? ' + video' : ''}`
                      : v.remoteSynced || v.permanentPlayUrl
                        ? 'Video · permanent cloud'
                        : 'Video'}
                    {v.linkKind ? ` · ${linkKindLabel(v.linkKind)}` : ''}
                  </span>
                  <a href={`#${savedHash(v)}`} className="lib-caption">{v.caption}</a>
                  <dl className="lib-meta">
                    <div><dt>By</dt><dd>@{v.username}</dd></div>
                    <div><dt>Published</dt><dd>{fmtDate(v.publishedAt)}</dd></div>
                    <div><dt>Saved</dt><dd>{fmtDate(v.savedAt)}</dd></div>
                  </dl>
                  <div className="lib-actions">
                    <a className="btn btn-sm btn-ink" href={`#${savedHash(v)}`}>
                      <IconPlay size={14} /> {lib ? 'Open folder' : 'Watch'}
                    </a>
                    <button type="button" className="btn btn-sm btn-ghost" onClick={() => { if (lib) setDownloadPick(v); else { downloadVideo(v); toast('Downloading MP4…') } }}>
                      <IconDownload size={14} /> Download
                    </button>
                    <button type="button" className="btn btn-sm btn-ghost" onClick={() => setSharePick(v)}>Share</button>
                    <button type="button" className="btn btn-sm btn-danger" onClick={() => setToDelete(v)}>
                      <IconTrash size={14} /> Delete
                    </button>
                  </div>
                </div>
              </li>
            )
          })}
        </ul>
      )}
      <DeleteDialog video={toDelete} onClose={() => setToDelete(null)} />
      <DownloadPicker video={downloadPick} onClose={() => setDownloadPick(null)} />
      <ShareDialog video={sharePick} onClose={() => setSharePick(null)} />
    </section>
  )
}

function DownloadPicker({ video, onClose }: { video: SavedVideo | null; onClose: () => void }) {
  const photos = video?.images || []
  const [picked, setPicked] = useState<Record<number, boolean>>({})
  const [pickVideo, setPickVideo] = useState(true)
  if (!video) return null
  const selectedPhotos = photos.map((_, i) => i).filter((i) => picked[i])
  const any = selectedPhotos.length > 0 || (pickVideo && !!(video.playUrl || video.permanentPlayUrl))
  return (
    <Modal open onClose={onClose} title="Download library">
      <p className="muted">Choose which files to download from this saved post.</p>
      <div className="actions" style={{ flexDirection: 'column', alignItems: 'stretch', marginTop: 12 }}>
        {photos.map((_src, i) => (
          <label key={i} style={{ display: 'flex', gap: 10, alignItems: 'center' }}>
            <input type="checkbox" checked={!!picked[i]} onChange={(e) => setPicked((p) => ({ ...p, [i]: e.target.checked }))} />
            <span>Photo {i + 1}</span>
          </label>
        ))}
        {(video.playUrl || video.permanentPlayUrl) && (
          <label style={{ display: 'flex', gap: 10, alignItems: 'center' }}>
            <input type="checkbox" checked={pickVideo} onChange={(e) => setPickVideo(e.target.checked)} />
            <span>Video</span>
          </label>
        )}
      </div>
      <div className="modal-actions">
        <button type="button" className="btn btn-ghost" onClick={onClose}>Cancel</button>
        <button type="button" className="btn btn-ink" disabled={!any} onClick={() => { downloadVideo(video, { photos: selectedPhotos, video: pickVideo }); toast('Download started'); onClose() }}>Download</button>
      </div>
    </Modal>
  )
}

function DeleteDialog({ video, onClose }: { video: SavedVideo | null; onClose: () => void }) {
  if (!video) return null
  return (
    <Modal open onClose={onClose} title="Delete from cloud?">
      <p className="muted">Remove <strong>{(video.caption || 'this item').slice(0, 80)}</strong> from your Keepclip cloud. This cannot be undone.</p>
      <div className="modal-actions">
        <button type="button" className="btn btn-ghost" onClick={onClose}>Keep</button>
        <button type="button" className="btn btn-danger" onClick={() => { actions.remove(video.videoId); toast('Deleted from your cloud'); onClose() }}>Delete permanently</button>
        <button type="button" className="btn btn-ink" onClick={() => { downloadVideo(video); actions.remove(video.videoId); toast('Downloaded, then deleted'); onClose() }}>Download & delete</button>
      </div>
    </Modal>
  )
}

export function SavedDetailView({ hash }: { hash: string }) {
  const { user, saved } = useStore()
  const id = hash.replace(/^saved_/, '')
  const video = saved.find((v) => v.videoId === id || savedHash(v) === hash)
  const [slideIndex, setSlideIndex] = useState(0)
  const [resolvedImages, setResolvedImages] = useState<string[]>([])
  const [playSrc, setPlaySrc] = useState<string | undefined>(undefined)
  const [coverSrc, setCoverSrc] = useState<string | undefined>(undefined)
  const [loadingMedia, setLoadingMedia] = useState(true)
  const [shareOpen, setShareOpen] = useState(false)

  useEffect(() => { setSlideIndex(0) }, [video?.videoId])

  useEffect(() => {
    if (!video || !user) { setLoadingMedia(false); return }
    let cancelled = false
    setLoadingMedia(true)
    const ownerId = video.ownerId || user.id
    const rawImages = (video.images || []).filter((u) => u && !u.startsWith('blob:'))
    ;(async () => {
      try {
        const imgs: string[] = []
        const count = Math.max(rawImages.length, 0)
        const tryCount = Math.max(count, 12)
        for (let i = 0; i < tryCount; i++) {
          const fallback = rawImages[i]
          const resolved = await resolvePlayableUrl(ownerId, video.videoId, `img_${i}`, fallback)
          if (resolved) imgs.push(resolved)
          else if (i < count && fallback) imgs.push(fallback)
          else if (i >= count && !resolved) break
        }
        const seen = new Set<string>()
        const unique = imgs.filter((u) => { if (seen.has(u)) return false; seen.add(u); return true })
        const play = video.permanentPlayUrl || (await resolvePlayableUrl(ownerId, video.videoId, 'video', video.playUrl?.startsWith('blob:') ? undefined : video.playUrl))
        const cover = video.permanentCoverUrl || (await resolvePlayableUrl(ownerId, video.videoId, 'cover', video.coverUrl?.startsWith('blob:') ? undefined : video.coverUrl))
        if (!cancelled) {
          setResolvedImages(unique.length ? unique : rawImages)
          setPlaySrc(play)
          setCoverSrc(cover || video.coverUrl || unique[0])
        }
      } finally {
        if (!cancelled) setLoadingMedia(false)
      }
    })()
    return () => { cancelled = true }
  }, [video?.videoId, user?.id])

  const lib = video ? isLibraryPost(video) : false
  const plat = video ? platformOf(video) : 'tiktok'
  const slides: GallerySlide[] = useMemo(() => {
    if (!video) return []
    const out: GallerySlide[] = []
    const imgs = resolvedImages.length ? resolvedImages : (video.images || []).filter((u) => u && !u.startsWith('blob:'))
    imgs.forEach((src, index) => out.push({ kind: 'image', src: mediaProxy(src, `img_${index}.jpg`) || src, index }))
    const hasVideo = !!(playSrc || video.permanentPlayUrl || (video.playUrl && !video.playUrl.startsWith('blob:'))) && (video.duration > 0 || !lib || plat === 'instagram' || plat === 'threads')
    if (hasVideo && (playSrc || video.permanentPlayUrl || video.playUrl)) {
      const raw = playSrc || video.permanentPlayUrl || video.playUrl || ''
      out.push({ kind: 'video', src: mediaProxy(raw, 'video.mp4') || raw })
    }
    return out
  }, [video, resolvedImages, playSrc, lib, plat])

  useEffect(() => {
    if (slides.length === 0) { setSlideIndex(0); return }
    if (slideIndex >= slides.length) setSlideIndex(slides.length - 1)
  }, [slides.length, slideIndex])

  if (!video) {
    return (
      <section className="view rise">
        <a className="back" href="#saved"><IconBack size={16} /> All saved</a>
        <div className="empty"><p>This save was not found in your cloud.</p><a className="btn btn-ink" href="#saved">Back to library</a></div>
      </section>
    )
  }

  const current = slides[slideIndex]
  const total = slides.length
  const photoCount = resolvedImages.length || video.images?.length || 0

  return (
    <section className="view rise">
      <a className="back" href="#saved"><IconBack size={16} /> All saved</a>
      <p className="kicker">{platformLabel(plat)} · {lib ? 'Library' : 'Video'}</p>
      <h1 className="view-title" style={{ maxWidth: '20ch' }}>{(video.caption || 'Untitled').slice(0, 80)}</h1>
      <div className="detail">
        <div className="player is-playing">
          {loadingMedia ? (
            <div className="skel skel-poster" style={{ aspectRatio: '16/9', minHeight: 180 }} />
          ) : total === 0 ? (
            <div className="empty" style={{ maxWidth: '100%' }}>
              <p>Media is missing from permanent cloud. Paste the same link again and Save once.</p>
              <a className="btn btn-ink" href="#link">Re-save link</a>
            </div>
          ) : current?.kind === 'video' ? (
            <video key={current.src} src={current.src} controls playsInline poster={mediaProxy(coverSrc || video.coverUrl, 'cover.jpg') || coverSrc || video.coverUrl} />
          ) : current?.kind === 'image' ? (
            <img key={current.src} src={current.src} alt={`Photo ${current.index + 1} of ${photoCount}`} />
          ) : (
            <Poster {...video} platform={plat} removed={video.sourceRemoved} />
          )}
          {total > 1 && (
            <div className="gallery-nav" role="navigation" aria-label="Library slides">
              <button type="button" className="btn btn-sm btn-ghost" disabled={slideIndex <= 0} onClick={() => setSlideIndex((i) => Math.max(0, i - 1))}>‹ Prev</button>
              <span className="mono dim gallery-count">{slideIndex + 1} / {total}</span>
              <button type="button" className="btn btn-sm btn-ghost" disabled={slideIndex >= total - 1} onClick={() => setSlideIndex((i) => Math.min(total - 1, i + 1))}>Next ›</button>
            </div>
          )}
        </div>
        <div className="detail-info">
          <dl className="facts">
            <div><dt>Source</dt><dd>{platformLabel(plat)}</dd></div>
            {video.linkKind && <div><dt>Link type</dt><dd>{linkKindLabel(video.linkKind)}</dd></div>}
            <div><dt>Type</dt><dd>{lib ? `Library · ${photoCount} photo${photoCount === 1 ? '' : 's'}${playSrc || video.permanentPlayUrl ? ' + video' : ''}` : 'Video'}</dd></div>
            <div><dt>By</dt><dd>@{video.username}</dd></div>
            <div><dt>Published</dt><dd>{fmtDateTime(video.publishedAt)}</dd></div>
            <div><dt>Saved</dt><dd>{fmtDateTime(video.savedAt)}</dd></div>
          </dl>
          <div className="actions">
            <button type="button" className="btn btn-accent" onClick={() => setShareOpen(true)}>Share</button>
            <button type="button" className="btn btn-ghost" onClick={() => openTikTok(video.link)}><IconExternal /> Original</button>
            <button type="button" className="btn btn-danger" onClick={() => { actions.remove(video.videoId); toast('Deleted'); go('saved') }}>Delete</button>
          </div>
        </div>
      </div>
      <ShareDialog video={shareOpen ? video : null} onClose={() => setShareOpen(false)} />
    </section>
  )
}
