import { useEffect, useState } from 'react'
import { Modal } from './Modal'
import { toast } from './Toast'
import { useStore, type SavedVideo } from '../lib'

const VERCEL_ORIGIN = 'https://keepclip.vercel.app'
const DUCKDNS_ORIGIN = 'https://keepclip.duckdns.org'

function dualShareLinks(code: string) {
  const c = (code || '').trim().toLowerCase()
  if (!c) return null
  const path = `/share/${c}`
  const origin = typeof location !== 'undefined' ? location.origin : VERCEL_ORIGIN
  return {
    current: `${origin}${path}`,
    vercel: `${VERCEL_ORIGIN}${path}`,
    duckdns: `${DUCKDNS_ORIGIN}${path}`,
  }
}

/** Permanent YourCode + Share URL for Discord / public view. */
export function ShareDialog({ video, onClose }: { video: SavedVideo | null; onClose: () => void }) {
  const { user } = useStore()
  const [shareUrl, setShareUrl] = useState('')
  const [shareCode, setShareCode] = useState('')
  const [yourCode, setYourCode] = useState('')
  const [permanent, setPermanent] = useState(false)
  const [savedYour, setSavedYour] = useState('')
  const [busy, setBusy] = useState(false)
  const [changing, setChanging] = useState(false)
  const [err, setErr] = useState('')
  const [successMsg, setSuccessMsg] = useState('')
  const [discordName, setDiscordName] = useState<string | null>(null)

  useEffect(() => {
    setShareUrl('')
    setShareCode('')
    setYourCode('')
    setSavedYour('')
    setPermanent(false)
    setChanging(false)
    setErr('')
    setSuccessMsg('')
    if (!video || !user) return
    let cancelled = false
    fetch(
      `/api/share?action=by-video&ownerId=${encodeURIComponent(user.id)}&videoId=${encodeURIComponent(video.videoId)}`,
    )
      .then((r) => r.json())
      .then((j) => {
        if (cancelled || !j?.ok) return
        if (j.permanent && j.yourCode) {
          setPermanent(true)
          setSavedYour(j.yourCode)
          setYourCode(j.yourCode)
        }
        if (j.shareUrl) setShareUrl(j.shareUrl)
        if (j.shareCode) setShareCode(j.shareCode)
      })
      .catch(() => {})
    fetch(`/api/discord?action=status&keepclipUserId=${encodeURIComponent(user.id)}`)
      .then((r) => r.json())
      .then((j) => {
        if (!cancelled && j?.linked && j.discordUsername) setDiscordName(j.discordUsername)
      })
      .catch(() => {})
    return () => {
      cancelled = true
    }
  }, [video?.videoId, user?.id])

  if (!video || !user) return null

  const snap = () => ({
    ownerId: user.id,
    videoId: video.videoId,
    caption: video.caption,
    username: video.username,
    authorName: video.authorName,
    mediaType: video.mediaType || (video.images?.length ? 'library' : 'video'),
    platform: video.platform,
    images: video.images,
    playUrl: video.playUrl,
    coverUrl: video.coverUrl,
    permanentPlayUrl: video.permanentPlayUrl,
    permanentCoverUrl: video.permanentCoverUrl,
    link: video.link,
    ownerDisplayName: user.displayName || user.email || '',
    ownerDiscordUsername: discordName || '',
  })

  const saveYourCode = async () => {
    const code = yourCode.trim().toLowerCase().replace(/[^a-z0-9_-]/g, '')
    if (code.length < 3) {
      setErr('YourCode needs at least 3 characters')
      return
    }
    setBusy(true)
    setErr('')
    setSuccessMsg('')
    try {
      const r = await fetch('/api/share?action=set-yourcode', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ...snap(), yourCode: code }),
      })
      const data = await r.json()
      if (!data?.ok) {
        setErr(data?.error || 'Could not save YourCode')
        setBusy(false)
        return
      }
      setPermanent(true)
      setChanging(false)
      setSavedYour(data.yourCode || code)
      setYourCode(data.yourCode || code)
      if (data.shareCode) setShareCode(data.shareCode)
      if (data.shareUrl) setShareUrl(data.shareUrl)
      setSuccessMsg('YourCode saved permanently')
      toast('YourCode saved')
    } catch {
      setErr('Network error saving YourCode')
    }
    setBusy(false)
  }

  const removePermanent = async () => {
    if (!savedYour) return
    setBusy(true)
    setErr('')
    try {
      const r = await fetch('/api/share?action=remove-yourcode', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ownerId: user.id, videoId: video.videoId, yourCode: savedYour }),
      })
      const data = await r.json()
      if (!data?.ok) {
        setErr(data?.error || 'Could not remove')
        setBusy(false)
        return
      }
      setPermanent(false)
      setSavedYour('')
      setYourCode('')
      setShareUrl('')
      setShareCode('')
      setSuccessMsg('YourCode and share link removed')
      toast('Removed')
    } catch {
      setErr('Network error')
    }
    setBusy(false)
  }

  return (
    <Modal open onClose={onClose} title="Share · YourCode">
      <p className="muted fine">
        Permanent YourCode is unique per item on your account. Share links work on both domains.
      </p>

      <div style={{ marginTop: 12, fontSize: '0.85rem' }}>
        <p>
          <span className="dim">Owner Keepclip · </span>
          <strong>{user.displayName || user.email || 'you'}</strong>
        </p>
        <p>
          <span className="dim">Owner Discord · </span>
          <strong>{discordName ? `@${discordName}` : 'Not connected'}</strong>
        </p>
      </div>

      {permanent && !changing ? (
        <div style={{ marginTop: 16 }}>
          <h3 style={{ fontSize: '0.95rem', margin: 0 }}>Permanent YourCode</h3>
          <p className="mono" style={{ fontSize: '1.25rem', letterSpacing: '0.06em', marginTop: 8 }}>
            {savedYour}
          </p>
          {(shareCode || shareUrl) &&
            (() => {
              const links =
                dualShareLinks(shareCode) ||
                ({
                  current: shareUrl,
                  vercel: shareUrl.includes('duckdns')
                    ? shareUrl.replace('keepclip.duckdns.org', 'keepclip.vercel.app')
                    : shareUrl,
                  duckdns: shareUrl.includes('vercel.app')
                    ? shareUrl.replace('keepclip.vercel.app', 'keepclip.duckdns.org')
                    : shareUrl,
                })
              return (
                <div style={{ marginTop: 10 }}>
                  <p className="fine dim" style={{ marginBottom: 6 }}>
                    Share links (same code · both domains)
                  </p>
                  {[
                    { label: 'This site', href: links.current },
                    { label: 'vercel.app', href: links.vercel },
                    { label: 'duckdns.org', href: links.duckdns },
                  ]
                    .filter((row, i, arr) => arr.findIndex((x) => x.href === row.href) === i)
                    .map((row) => (
                      <div key={row.label} className="actions" style={{ marginTop: 6, flexWrap: 'wrap' }}>
                        <span className="fine dim" style={{ minWidth: 72 }}>
                          {row.label}
                        </span>
                        <input className="search mono" readOnly value={row.href} style={{ flex: 1, minWidth: 140 }} />
                        <button
                          type="button"
                          className="btn btn-sm btn-ink"
                          onClick={() => {
                            void navigator.clipboard.writeText(row.href)
                            toast('Copied ' + row.label)
                          }}
                        >
                          Copy
                        </button>
                        <a className="btn btn-sm btn-ghost" href={row.href} target="_blank" rel="noopener noreferrer">
                          Open
                        </a>
                      </div>
                    ))}
                  {shareCode && <p className="fine mono dim">sharecode: {shareCode}</p>}
                </div>
              )
            })()}
          <p className="fine muted" style={{ marginTop: 8 }}>
            Discord: <code className="mono">/keepclip share yourcode:{savedYour}</code>
          </p>
          <div className="actions" style={{ marginTop: 12, flexWrap: 'wrap' }}>
            <button type="button" className="btn btn-sm btn-ghost" disabled={busy} onClick={() => setChanging(true)}>
              Change YourCode
            </button>
            <button type="button" className="btn btn-sm btn-danger" disabled={busy} onClick={() => void removePermanent()}>
              Remove (YourCode + Share Link)
            </button>
          </div>
        </div>
      ) : (
        <div style={{ marginTop: 16 }}>
          <h3 style={{ fontSize: '0.95rem', margin: 0 }}>
            {changing ? 'Change YourCode' : 'Save YourCode (permanent)'}
          </h3>
          <p className="muted fine">Creates share link automatically. Cannot save the same code on two different items.</p>
          <label className="field" style={{ marginTop: 8 }}>
            <span>YourCode</span>
            <input
              className="mono"
              value={yourCode}
              onChange={(e) => setYourCode(e.target.value.toLowerCase().replace(/[^a-z0-9_-]/g, '').slice(0, 32))}
              placeholder="e.g. cast24"
              maxLength={32}
            />
          </label>
          <div className="actions" style={{ marginTop: 8, flexWrap: 'wrap' }}>
            <button
              type="button"
              className="btn btn-sm btn-accent"
              disabled={busy || yourCode.length < 3}
              onClick={() => void saveYourCode()}
            >
              {busy ? 'Saving…' : changing ? 'Save new YourCode' : 'Save YourCode'}
            </button>
            {changing && (
              <button type="button" className="btn btn-sm btn-ghost" disabled={busy} onClick={() => setChanging(false)}>
                Cancel
              </button>
            )}
          </div>
        </div>
      )}

      {successMsg && (
        <p className="fine" style={{ color: '#2a7f3e', marginTop: 12 }}>
          {successMsg}
        </p>
      )}
      {err && <p className="field-error">{err}</p>}
      <div className="modal-actions">
        <button type="button" className="btn btn-ghost" onClick={onClose}>
          Close
        </button>
      </div>
    </Modal>
  )
}
