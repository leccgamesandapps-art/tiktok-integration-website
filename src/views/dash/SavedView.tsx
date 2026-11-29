import { useState } from 'react'
import { IconBack, IconDownload, IconExternal, IconPlay, IconTrash } from '../../components/Icons'
import { Modal } from '../../components/Modal'
import { Poster } from '../../components/Poster'
import { toast } from '../../components/Toast'
import { isLibraryPost } from '../../fixtures'
import {
  actions,
  downloadVideo,
  fmtDate,
  fmtDateTime,
  fmtDuration,
  go,
  openTikTok,
  savedHash,
  useStore,
  type SavedVideo,
} from '../../lib'

type Sort = 'saved' | 'published'

export function SavedView() {
  const { saved } = useStore()
  const [q, setQ] = useState('')
  const [sort, setSort] = useState<Sort>('saved')
  const [toDelete, setToDelete] = useState<SavedVideo | null>(null)
  const [downloadPick, setDownloadPick] = useState<SavedVideo | null>(null)

  const list = saved
    .filter((v) => `${v.caption} ${v.username} ${v.authorName}`.toLowerCase().includes(q.toLowerCase()))
    .sort((a, b) =>
      sort === 'saved' ? b.savedAt.localeCompare(a.savedAt) : b.publishedAt.localeCompare(a.publishedAt),
    )
  const totalMB = saved.reduce((n, v) => n + v.sizeMB, 0)
  const libCount = saved.filter((v) => isLibraryPost(v)).length
  const videoCount = saved.length - libCount

  return (
    <section className="view rise">
      <p className="kicker">
        Saved · {saved.length} items ({videoCount} video · {libCount} library) · {totalMB.toFixed(1)} MB in your cloud
      </p>
      <h1 className="view-title">Your cloud library</h1>

      {saved.length > 0 && (
        <div className="toolbar">
          <input
            className="search"
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="Search caption or @username"
            aria-label="Search saved"
          />
          <div className="seg" role="group" aria-label="Sort">
            <button type="button" className={sort === 'saved' ? 'on' : ''} onClick={() => setSort('saved')}>
              Date saved
            </button>
            <button type="button" className={sort === 'published' ? 'on' : ''} onClick={() => setSort('published')}>
              Date published
            </button>
          </div>
        </div>
      )}

      {saved.length === 0 ? (
        <div className="empty">
          <p>Nothing in your cloud yet. Paste a TikTok video or photo link to start.</p>
          <a className="btn btn-ink" href="#link">
            Add a link
          </a>
        </div>
      ) : list.length === 0 ? (
        <div className="empty">
          <p>No saves match “{q}”.</p>
        </div>
      ) : (
        <ul className="lib">
          {list.map((v) => {
            const lib = isLibraryPost(v)
            const imgCount = v.images?.length || 0
            return (
              <li key={v.videoId} className="lib-item">
                <a href={`#${savedHash(v)}`} className="lib-poster" aria-label={`Open ${v.caption}`}>
                  {lib && (v.coverUrl || v.images?.[0]) ? (
                    <img
                      src={v.coverUrl || v.images?.[0]}
                      alt=""
                      style={{ width: '100%', height: '100%', objectFit: 'cover', borderRadius: 12 }}
                    />
                  ) : (
                    <Poster {...v} removed={v.sourceRemoved} compact />
                  )}
                  <span className="lib-play">
                    <IconPlay size={20} />
                  </span>
                </a>
                <div className="lib-body">
                  <span className="mono dim">
                    {lib
                      ? `Library · ${imgCount} photo${imgCount === 1 ? '' : 's'}${v.playUrl ? ' + video' : ''}`
                      : 'Video'}
                  </span>
                  <a href={`#${savedHash(v)}`} className="lib-caption">
                    {v.caption}
                  </a>
                  <dl className="lib-meta">
                    <div>
                      <dt>By</dt>
                      <dd>@{v.username}</dd>
                    </div>
                    <div>
                      <dt>Published</dt>
                      <dd>{fmtDate(v.publishedAt)}</dd>
                    </div>
                    <div>
                      <dt>Saved</dt>
                      <dd>{fmtDate(v.savedAt)}</dd>
                    </div>
                  </dl>
                  <div className="lib-actions">
                    <a className="btn btn-sm btn-ink" href={`#${savedHash(v)}`}>
                      <IconPlay size={14} /> {lib ? 'Open folder' : 'Watch'}
                    </a>
                    <button
                      type="button"
                      className="btn btn-sm btn-ghost"
                      onClick={() => {
                        if (lib) setDownloadPick(v)
                        else {
                          downloadVideo(v)
                          toast('Downloading MP4…')
                        }
                      }}
                    >
                      <IconDownload size={14} /> Download
                    </button>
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
    </section>
  )
}

function DownloadPicker({ video, onClose }: { video: SavedVideo | null; onClose: () => void }) {
  const photos = video?.images || []
  const [picked, setPicked] = useState<Record<number, boolean>>({})
  const [pickVideo, setPickVideo] = useState(true)

  // reset when video changes
  const open = !!video
  if (video && Object.keys(picked).length === 0 && photos.length) {
    // default all selected on first open — handled via effect-like init in submit
  }

  const toggle = (i: number) => setPicked((p) => ({ ...p, [i]: !p[i] }))

  const allSelected = () => {
    if (!video) return
    const photoIdx =
      Object.keys(picked).length === 0
        ? photos.map((_, i) => i)
        : Object.entries(picked)
            .filter(([, on]) => on)
            .map(([i]) => Number(i))
    const usePhotos = Object.keys(picked).length === 0 ? photos.map((_, i) => i) : photoIdx
    downloadVideo(video, { photos: usePhotos, video: !!(video.playUrl && pickVideo) })
    toast('Downloading selected files…')
    onClose()
    setPicked({})
  }

  return (
    <Modal open={open} onClose={onClose} title="Choose files to download">
      {video && (
        <>
          <p className="muted">
            Library · @{video.username} · “{video.caption}”
          </p>
          <ul style={{ listStyle: 'none', padding: 0, margin: '12px 0' }}>
            {photos.map((src, i) => (
              <li key={src} style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 8 }}>
                <input
                  type="checkbox"
                  id={`dl-p-${i}`}
                  checked={Object.keys(picked).length === 0 ? true : !!picked[i]}
                  onChange={() => {
                    if (Object.keys(picked).length === 0) {
                      const init: Record<number, boolean> = {}
                      photos.forEach((_, j) => {
                        init[j] = j === i ? false : true
                      })
                      setPicked(init)
                    } else toggle(i)
                  }}
                />
                <label htmlFor={`dl-p-${i}`} className="mono">
                  Photo {i + 1}
                </label>
              </li>
            ))}
            {video.playUrl && (
              <li style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                <input
                  type="checkbox"
                  id="dl-v"
                  checked={pickVideo}
                  onChange={() => setPickVideo((x) => !x)}
                />
                <label htmlFor="dl-v" className="mono">
                  Video (MP4)
                </label>
              </li>
            )}
          </ul>
          <div className="modal-actions">
            <button type="button" className="btn btn-ink" onClick={allSelected}>
              <IconDownload size={16} /> Download selected
            </button>
            <button type="button" className="btn btn-ghost" onClick={onClose}>
              Cancel
            </button>
          </div>
        </>
      )}
    </Modal>
  )
}

export function DeleteDialog({
  video,
  onClose,
  onDone,
}: {
  video: SavedVideo | null
  onClose: () => void
  onDone?: () => void
}) {
  const finish = (download: boolean) => {
    if (!video) return
    if (download) downloadVideo(video)
    actions.remove(video.videoId)
    toast(download ? 'Downloaded and permanently deleted' : 'Permanently deleted')
    onClose()
    onDone?.()
  }
  const lib = video ? isLibraryPost(video) : false
  return (
    <Modal open={!!video} onClose={onClose} title={lib ? 'Delete this library?' : 'Delete this video?'}>
      {video && (
        <>
          <p className="muted">
            “{video.caption}” by @{video.username} will be removed from your Keepclip cloud.
            {video.sourceRemoved && (
              <strong className="warn"> The original is no longer on TikTok — this is the only copy.</strong>
            )}
          </p>
          <div className="modal-actions">
            <button type="button" className="btn btn-ink" onClick={() => finish(true)}>
              <IconDownload size={16} /> Download & delete permanently
            </button>
            <button type="button" className="btn btn-danger" onClick={() => finish(false)}>
              <IconTrash size={16} /> Delete permanently
            </button>
            <button type="button" className="btn btn-ghost" onClick={onClose}>
              Cancel
            </button>
          </div>
        </>
      )}
    </Modal>
  )
}

export function SavedDetailView({ hash }: { hash: string }) {
  const { saved } = useStore()
  const video = saved.find((v) => savedHash(v) === hash)
  const [toDelete, setToDelete] = useState<SavedVideo | null>(null)
  const [imgIndex, setImgIndex] = useState(0)
  const [downloadPick, setDownloadPick] = useState(false)

  if (!video) {
    return (
      <section className="view rise">
        <a className="back" href="#saved">
          <IconBack size={16} /> All saved
        </a>
        <div className="empty">
          <p>This item isn’t in your library anymore.</p>
          <a className="btn btn-ink" href="#saved">
            Back to saved
          </a>
        </div>
      </section>
    )
  }

  const lib = isLibraryPost(video)
  const images = video.images || []

  return (
    <section className="view rise">
      <a className="back" href="#saved">
        <IconBack size={16} /> All saved
      </a>
      <div className="detail">
        {lib ? (
          <ImageGallery images={images} cover={video.coverUrl} index={imgIndex} setIndex={setImgIndex} playUrl={video.playUrl} />
        ) : (
          <RealPlayer video={video} />
        )}
        <div className="detail-info">
          <p className="kicker">{lib ? 'Library folder in your cloud' : 'Saved in your cloud'}</p>
          <h1 className="view-title sm">{video.caption}</h1>
          <dl className="facts">
            <div>
              <dt>Type</dt>
              <dd>
                {lib
                  ? `Library · ${images.length} photo${images.length === 1 ? '' : 's'}${video.playUrl ? ' + video' : ''} (one TikTok link)`
                  : 'Single video'}
              </dd>
            </div>
            <div>
              <dt>Published by</dt>
              <dd>
                @{video.username} <span className="dim">· {video.authorName}</span>
              </dd>
            </div>
            <div>
              <dt>TikTok link</dt>
              <dd className="mono" style={{ wordBreak: 'break-all' }}>
                {video.link}
              </dd>
            </div>
            <div>
              <dt>Published on TikTok</dt>
              <dd>{fmtDateTime(video.publishedAt)}</dd>
            </div>
            <div>
              <dt>Saved on Keepclip</dt>
              <dd>{fmtDateTime(video.savedAt)}</dd>
            </div>
            {!lib && (
              <div>
                <dt>Length · size</dt>
                <dd>
                  {fmtDuration(video.duration)} · {video.sizeMB} MB
                </dd>
              </div>
            )}
            {lib && (
              <div>
                <dt>Size</dt>
                <dd>{video.sizeMB} MB (estimated)</dd>
              </div>
            )}
          </dl>
          <div className="actions">
            <button
              type="button"
              className="btn btn-ink"
              onClick={() => {
                if (lib) setDownloadPick(true)
                else {
                  downloadVideo(video)
                  toast('Downloading MP4…')
                }
              }}
            >
              <IconDownload /> {lib ? 'Download files…' : 'Download MP4'}
            </button>
            {!video.sourceRemoved && (
              <button type="button" className="btn btn-ghost" onClick={() => openTikTok(video.link)}>
                <IconExternal /> View on TikTok
              </button>
            )}
            <button type="button" className="btn btn-danger" onClick={() => setToDelete(video)}>
              <IconTrash /> Delete
            </button>
          </div>
        </div>
      </div>
      <DeleteDialog video={toDelete} onClose={() => setToDelete(null)} onDone={() => go('saved')} />
      <DownloadPicker video={downloadPick ? video : null} onClose={() => setDownloadPick(false)} />
    </section>
  )
}

function ImageGallery({
  images,
  cover,
  index,
  setIndex,
  playUrl,
}: {
  images: string[]
  cover?: string
  index: number
  setIndex: (n: number | ((i: number) => number)) => void
  playUrl?: string
}) {
  const list = images.length ? images : cover ? [cover] : []
  if (!list.length && !playUrl) {
    return (
      <div className="player">
        <p className="fine center" style={{ padding: 12 }}>
          No files stored. Re-save this TikTok link.
        </p>
      </div>
    )
  }
  return (
    <div className="player is-playing">
      {list.length > 0 && (
        <img
          src={list[Math.min(index, list.length - 1)]}
          alt={`Photo ${index + 1}`}
          style={{
            width: '100%',
            borderRadius: 16,
            background: '#000',
            maxHeight: '50vh',
            objectFit: 'contain',
          }}
        />
      )}
      {list.length > 1 && (
        <div className="actions" style={{ marginTop: 8, justifyContent: 'center' }}>
          <button
            type="button"
            className="btn btn-sm btn-ghost"
            disabled={index <= 0}
            onClick={() => setIndex((i) => Math.max(0, i - 1))}
          >
            Prev
          </button>
          <span className="mono dim">
            {index + 1} / {list.length}
          </span>
          <button
            type="button"
            className="btn btn-sm btn-ghost"
            disabled={index >= list.length - 1}
            onClick={() => setIndex((i) => Math.min(list.length - 1, i + 1))}
          >
            Next
          </button>
        </div>
      )}
      {playUrl && (
        <video
          key={playUrl}
          controls
          playsInline
          preload="metadata"
          style={{ width: '100%', borderRadius: 16, background: '#000', maxHeight: '40vh', marginTop: 12 }}
        >
          <source src={playUrl} type="video/mp4" />
        </video>
      )}
    </div>
  )
}

function RealPlayer({ video }: { video: SavedVideo }) {
  const src = video.playUrl || video.downloadUrl
  if (!src) {
    return (
      <div className="player">
        <Poster {...video} removed={video.sourceRemoved} />
        <p className="fine center" style={{ padding: 12 }}>
          No playable file stored. Re-save the link from the Link tab.
        </p>
      </div>
    )
  }
  return (
    <div className="player is-playing">
      <video
        key={src}
        controls
        playsInline
        preload="metadata"
        poster={video.coverUrl || undefined}
        style={{ width: '100%', borderRadius: 16, background: '#000', maxHeight: '70vh' }}
      >
        <source src={src} type="video/mp4" />
      </video>
    </div>
  )
}
