import { useState } from 'react'
import { IconBack, IconDownload, IconExternal, IconPlay, IconTrash } from '../../components/Icons'
import { Modal } from '../../components/Modal'
import { Poster } from '../../components/Poster'
import { toast } from '../../components/Toast'
import { isImagePost } from '../../fixtures'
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

  const list = saved
    .filter((v) => `${v.caption} ${v.username} ${v.authorName}`.toLowerCase().includes(q.toLowerCase()))
    .sort((a, b) =>
      sort === 'saved' ? b.savedAt.localeCompare(a.savedAt) : b.publishedAt.localeCompare(a.publishedAt),
    )
  const totalMB = saved.reduce((n, v) => n + v.sizeMB, 0)
  const photoCount = saved.filter((v) => isImagePost(v)).length
  const videoCount = saved.length - photoCount

  return (
    <section className="view rise">
      <p className="kicker">
        Saved · {saved.length} items ({videoCount} video · {photoCount} photo) · {totalMB.toFixed(1)} MB in your cloud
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
            const photo = isImagePost(v)
            const imgCount = v.images?.length || 0
            return (
              <li key={v.videoId} className="lib-item">
                <a href={`#${savedHash(v)}`} className="lib-poster" aria-label={`Open ${v.caption}`}>
                  {photo && v.coverUrl ? (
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
                  <span className="mono dim">{photo ? `Photos · ${imgCount}` : 'Video'}</span>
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
                      <IconPlay size={14} /> {photo ? 'View' : 'Watch'}
                    </a>
                    <button
                      type="button"
                      className="btn btn-sm btn-ghost"
                      onClick={() => {
                        downloadVideo(v)
                        toast(photo ? 'Downloading images…' : 'Downloading MP4…')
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
    </section>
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
  const photo = video ? isImagePost(video) : false
  return (
    <Modal open={!!video} onClose={onClose} title={photo ? 'Delete these photos?' : 'Delete this video?'}>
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

  const photo = isImagePost(video)
  const images = video.images || []

  return (
    <section className="view rise">
      <a className="back" href="#saved">
        <IconBack size={16} /> All saved
      </a>
      <div className="detail">
        {photo ? <ImageGallery images={images} cover={video.coverUrl} index={imgIndex} setIndex={setImgIndex} /> : <RealPlayer video={video} />}
        <div className="detail-info">
          <p className="kicker">Saved in your cloud</p>
          <h1 className="view-title sm">{video.caption}</h1>
          <dl className="facts">
            <div>
              <dt>Type</dt>
              <dd>{photo ? `Photos · ${images.length} (this TikTok link only)` : 'Video'}</dd>
            </div>
            <div>
              <dt>Published by</dt>
              <dd>
                @{video.username} <span className="dim">· {video.authorName}</span>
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
            {!photo && (
              <div>
                <dt>Length · size</dt>
                <dd>
                  {fmtDuration(video.duration)} · {video.sizeMB} MB
                </dd>
              </div>
            )}
            {photo && (
              <div>
                <dt>Size</dt>
                <dd>{video.sizeMB} MB (estimated)</dd>
              </div>
            )}
            <div>
              <dt>Original</dt>
              <dd>
                {video.sourceRemoved ? (
                  <span className="badge badge-warn">Removed from TikTok — your copy is safe</span>
                ) : (
                  <span className="badge">Still on TikTok</span>
                )}
              </dd>
            </div>
          </dl>
          <div className="actions">
            <button
              type="button"
              className="btn btn-ink"
              onClick={() => {
                downloadVideo(video)
                toast(photo ? 'Downloading images…' : 'Downloading MP4…')
              }}
            >
              <IconDownload /> {photo ? 'Download images' : 'Download MP4'}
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
    </section>
  )
}

function ImageGallery({
  images,
  cover,
  index,
  setIndex,
}: {
  images: string[]
  cover?: string
  index: number
  setIndex: (n: number | ((i: number) => number)) => void
}) {
  const list = images.length ? images : cover ? [cover] : []
  if (!list.length) {
    return (
      <div className="player">
        <p className="fine center" style={{ padding: 12 }}>
          No images stored. Re-save this TikTok link.
        </p>
      </div>
    )
  }
  return (
    <div className="player is-playing">
      <img
        src={list[Math.min(index, list.length - 1)]}
        alt={`Photo ${index + 1}`}
        style={{
          width: '100%',
          borderRadius: 16,
          background: '#000',
          maxHeight: '70vh',
          objectFit: 'contain',
        }}
      />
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
