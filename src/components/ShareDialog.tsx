import { useEffect, useState } from 'react'
import { Modal } from './Modal'
import { toast } from './Toast'
import { useStore, type SavedVideo } from '../lib'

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
    ownerDisplayName: user.displayName || user.email || video.username,
    ownerDiscordUsername: discordName || undefined,
  })

  const saveYourCode = async () => {
    const code = yourCode.trim().toLowerCase().replace(/[^a-z0-9_-]/g, '')
    if (code.length < 3) {
      setErr('YourCode needs at least 3 letters or numbers')
      return
    }
    setBusy(true)
    setErr('')
    setSuccessMsg('')
    try {
      const res = await fetch('/api/share?action=set-yourcode', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ...snap(), yourCode: code }),
      })
      const data = await res.json()
      if (!res.ok || !data.ok) throw new Error(data.error || 'Failed to save YourCode')
      setPermanent(true)
      setChanging(false)
      setSavedYour(data.yourCode)
      setYourCode(data.yourCode)
      if (data.shareUrl) {
        setShareUrl(data.shareUrl)
        setShareCode(data.shareCode || '')
      }
      toast(`YourCode “${data.yourCode}” saved permanently`)
      setSuccessMsg(`Permanent. Share link ready. Discord: /keepclip share yourcode:${data.yourCode}`)
    } catch (e) {
      setErr(e instanceof Error ? e.message : 'Could not save YourCode')
    }
    setBusy(false)
  }

  const removePermanent = async () => {
    if (!savedYour) return
    if (!confirm(`Remove permanent YourCode “${savedYour}” and its share link?`)) return
    setBusy(true)
    setErr('')
    try {
      const res = await fetch('/api/share?action=remove-yourcode', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ownerId: user.id, videoId: video.videoId, yourCode: savedYour }),
      })
      const data = await res.json()
      if (!res.ok || !data.ok) throw new Error(data.error || 'Could not remove')
      setPermanent(false)
      setSavedYour('')
      setYourCode('')
      setShareUrl('')
      setShareCode('')
      setChanging(false)
      toast('YourCode and share link removed')
    } catch (e) {
      setErr(e instanceof Error ? e.message : 'Remove failed')
    }
    setBusy(false)
  }

  return (
    <Modal open onClose={onClose} title="Share">
      <p className="muted fine">
        Saving a YourCode makes it <strong>permanent</strong> for this item and creates a public share link.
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
          {shareUrl && (
            <div className="actions" style={{ marginTop: 8, flexWrap: 'wrap' }}>
              <input className="search mono" readOnly value={shareUrl} style={{ flex: 1, minWidth: 140 }} />
              <button
                type="button"
                className="btn btn-sm btn-ink"
                onClick={() => {
                  void navigator.clipboard.writeText(shareUrl)
                  toast('Share link copied')
                }}
              >
                Copy link
              </button>
              <a className="btn btn-sm btn-ghost" href={shareUrl} target="_blank" rel="noopener noreferrer">
                Open
              </a>
            </div>
          )}
          {shareCode && <p className="fine mono dim">sharecode: {shareCode}</p>}
          <p className="fine muted" style={{ marginTop: 8 }}>
            Discord:{' '}
            <code className="mono">/keepclip share yourcode:{savedYour}</code>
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
