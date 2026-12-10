import { useEffect, useState } from 'react'
import { Modal } from './Modal'
import { toast } from './Toast'
import { useStore, type SavedVideo } from '../lib'

/** Share URL (public) is different from YourCode (Discord /keepclip share). */
export function ShareDialog({ video, onClose }: { video: SavedVideo | null; onClose: () => void }) {
  const { user } = useStore()
  const [shareUrl, setShareUrl] = useState('')
  const [shareCode, setShareCode] = useState('')
  const [yourCode, setYourCode] = useState('')
  const [busy, setBusy] = useState(false)
  const [savedYour, setSavedYour] = useState('')
  const [err, setErr] = useState('')
  const [successMsg, setSuccessMsg] = useState('')

  useEffect(() => {
    setShareUrl('')
    setShareCode('')
    setYourCode('')
    setSavedYour('')
    setErr('')
    setSuccessMsg('')
  }, [video?.videoId])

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
  })

  const createShareUrl = async () => {
    setBusy(true)
    setErr('')
    setSuccessMsg('')
    try {
      const res = await fetch('/api/share?action=create-public', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(snap()),
      })
      const data = await res.json()
      if (!res.ok || !data.ok) throw new Error(data.error || 'Failed to create share link')
      setShareUrl(data.url)
      setShareCode(data.shareCode)
      toast('Share link ready')
      setSuccessMsg('Share link created successfully.')
    } catch (e) {
      setErr(e instanceof Error ? e.message : 'Could not create share URL')
    }
    setBusy(false)
  }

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
      setSavedYour(data.yourCode)
      if (data.shareUrl) {
        setShareUrl(data.shareUrl)
        setShareCode(data.shareCode || '')
      }
      toast(`YourCode “${data.yourCode}” saved for Discord`)
      setSuccessMsg(`YourCode “${data.yourCode}” is now linked to this save. Use it in Discord with /keepclip share.`)
    } catch (e) {
      setErr(e instanceof Error ? e.message : 'Could not save YourCode. Check your connection and try again.')
    }
    setBusy(false)
  }

  return (
    <Modal open onClose={onClose} title="Share">
      <p className="muted">
        Two different codes: a <strong>Share URL</strong> anyone can open, and a <strong>YourCode</strong> for Discord{' '}
        <code className="mono">/keepclip share</code>.
      </p>

      <div style={{ marginTop: 16 }}>
        <h3 style={{ fontSize: '0.95rem', margin: 0 }}>1 · Share URL</h3>
        <p className="muted fine">Public link — not the same as YourCode.</p>
        {shareUrl ? (
          <div className="actions" style={{ marginTop: 8, flexWrap: 'wrap' }}>
            <input className="search mono" readOnly value={shareUrl} style={{ flex: 1, minWidth: 160 }} />
            <button
              type="button"
              className="btn btn-sm btn-ink"
              onClick={() => {
                void navigator.clipboard.writeText(shareUrl)
                toast('Share link copied')
              }}
            >
              Copy Share Link
            </button>
          </div>
        ) : (
          <button
            type="button"
            className="btn btn-sm btn-ink"
            style={{ marginTop: 8 }}
            disabled={busy}
            onClick={() => void createShareUrl()}
          >
            Create Share Link
          </button>
        )}
        {shareCode && <p className="fine mono dim">sharecode: {shareCode}</p>}
      </div>

      <div style={{ marginTop: 20 }}>
        <h3 style={{ fontSize: '0.95rem', margin: 0 }}>2 · Share to Discord</h3>
        <p className="muted fine">
          Save a YourCode on this account. After <code className="mono">/keepclip connect</code>:{' '}
          <code className="mono">/keepclip share username:… yourcode:{savedYour || 'yourcode'}</code>
        </p>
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
        <button
          type="button"
          className="btn btn-sm btn-accent"
          style={{ marginTop: 8 }}
          disabled={busy || yourCode.length < 3}
          onClick={() => void saveYourCode()}
        >
          {busy ? 'Saving…' : 'Save YourCode to account'}
        </button>
        {savedYour && (
          <p className="fine" style={{ marginTop: 8, color: 'var(--accent)' }}>
            Saved. Discord:{' '}
            <code className="mono">/keepclip share username:someone yourcode:{savedYour}</code>
          </p>
        )}
      </div>

      {successMsg && <p className="fine" style={{ color: '#2a7f3e', marginTop: 12 }}>{successMsg}</p>}
      {err && <p className="field-error">{err}</p>}
      <div className="modal-actions">
        <button type="button" className="btn btn-ghost" onClick={onClose}>
          Close
        </button>
      </div>
    </Modal>
  )
}
