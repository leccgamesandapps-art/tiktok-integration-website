import type { VercelRequest, VercelResponse } from '@vercel/node'

/**
 * Share API
 * POST ?action=create-public  { ownerId, videoId, caption, username, mediaType, images?, playUrl?, coverUrl?, permanentPlayUrl?, permanentCoverUrl? }
 *   → { shareCode, url }   // keepclip.vercel.app/share/{shareCode}
 * POST ?action=set-yourcode  { ownerId, videoId, yourCode, ...media snapshot }
 *   → { yourCode }         // Discord /keepclip share uses this (scoped to owner)
 * GET  ?action=public&code=
 * GET  ?action=lookup-yourcode&ownerId=&yourCode=
 */
export const config = { maxDuration: 30 }

function blobToken() {
  return process.env.CLOUD_READ_WRITE_TOKEN || process.env.BLOB_READ_WRITE_TOKEN
}

function randomCode(len = 10) {
  const chars = 'abcdefghjkmnpqrstuvwxyz23456789'
  const arr = new Uint8Array(len)
  crypto.getRandomValues(arr)
  let out = ''
  for (let i = 0; i < len; i++) out += chars[arr[i] % chars.length]
  return out
}

function normalizeYourCode(raw: string) {
  return String(raw || '')
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9_-]/g, '')
    .slice(0, 32)
}

type MediaSnap = {
  ownerId: string
  videoId: string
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
}

export default async function handler(req: VercelRequest, res: VercelResponse) {
  res.setHeader('Access-Control-Allow-Origin', '*')
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS')
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type')
  if (req.method === 'OPTIONS') return res.status(204).end()

  const action = String(req.query.action || '').toLowerCase()
  const token = blobToken()
  if (!token) return res.status(503).json({ ok: false, error: 'Blob not configured' })

  try {
    if (action === 'public' || (req.method === 'GET' && req.query.code)) {
      const code = String(req.query.code || '').trim().toLowerCase()
      if (!code) return res.status(400).json({ ok: false, error: 'code required' })
      const { list } = await import('@vercel/blob')
      const listed = await list({ prefix: `share/public/${code}.json`, token })
      const blob = listed.blobs.find((b) => b.pathname.endsWith(`${code}.json`))
      if (!blob?.url) return res.status(404).json({ ok: false, error: 'Share not found' })
      const data = await (await fetch(blob.url)).json()
      return res.status(200).json({ ok: true, share: data })
    }

    if (action === 'lookup-yourcode') {
      const ownerId = String(req.query.ownerId || '').trim()
      const yourCode = normalizeYourCode(String(req.query.yourCode || ''))
      if (!ownerId || !yourCode) {
        return res.status(400).json({ ok: false, error: 'ownerId and yourCode required' })
      }
      const { list } = await import('@vercel/blob')
      const listed = await list({ prefix: `share/yourcode/${ownerId}/${yourCode}.json`, token })
      const blob = listed.blobs[0]
      if (!blob?.url) return res.status(404).json({ ok: false, error: 'YourCode not found on this account' })
      const data = await (await fetch(blob.url)).json()
      return res.status(200).json({ ok: true, item: data })
    }

    if (req.method !== 'POST') return res.status(405).json({ ok: false, error: 'POST required' })
    const body = typeof req.body === 'string' ? JSON.parse(req.body) : req.body || {}

    if (action === 'create-public') {
      const snap = body as MediaSnap
      if (!snap.ownerId || !snap.videoId) {
        return res.status(400).json({ ok: false, error: 'ownerId and videoId required' })
      }
      const shareCode = randomCode(12)
      const payload = {
        shareCode,
        ...snap,
        createdAt: new Date().toISOString(),
        kind: 'public' as const,
      }
      const { put } = await import('@vercel/blob')
      await put(`share/public/${shareCode}.json`, JSON.stringify(payload), {
        access: 'public',
        contentType: 'application/json',
        token,
        addRandomSuffix: false,
      })
      // index by owner+video for reuse
      await put(`share/by-video/${snap.ownerId}/${snap.videoId}.json`, JSON.stringify({ shareCode }), {
        access: 'public',
        contentType: 'application/json',
        token,
        addRandomSuffix: false,
      })
      return res.status(200).json({
        ok: true,
        shareCode,
        url: `https://keepclip.vercel.app/share/${shareCode}`,
      })
    }

    if (action === 'set-yourcode') {
      const snap = body as MediaSnap & { yourCode?: string }
      const yourCode = normalizeYourCode(snap.yourCode || '')
      if (!snap.ownerId || !snap.videoId || yourCode.length < 3) {
        return res.status(400).json({
          ok: false,
          error: 'ownerId, videoId, and yourCode (min 3 letters/numbers) required',
        })
      }
      // Ensure a public share URL exists too (different code). Non-fatal if it fails.
      let shareCode = ''
      try {
        const { list } = await import('@vercel/blob')
        const existing = await list({ prefix: `share/by-video/${snap.ownerId}/${snap.videoId}.json`, token })
        if (existing.blobs[0]?.url) {
          const j = await (await fetch(existing.blobs[0].url)).json()
          shareCode = j.shareCode || ''
        }
      } catch { /* ignore */ }
      if (!shareCode) {
        try {
          shareCode = randomCode(12)
          const { put } = await import('@vercel/blob')
          await put(
            `share/public/${shareCode}.json`,
            JSON.stringify({
              shareCode,
              ...snap,
              createdAt: new Date().toISOString(),
              kind: 'public',
            }),
            { access: 'public', contentType: 'application/json', token, addRandomSuffix: false },
          )
          await put(`share/by-video/${snap.ownerId}/${snap.videoId}.json`, JSON.stringify({ shareCode }), {
            access: 'public',
            contentType: 'application/json',
            token,
            addRandomSuffix: false,
          })
        } catch (e) {
          console.warn('public share create failed, continuing with YourCode only', e)
          shareCode = ''
        }
      }

      const payload = {
        yourCode,
        shareCode,
        ownerId: snap.ownerId,
        videoId: snap.videoId,
        caption: snap.caption || '',
        username: snap.username || '',
        authorName: snap.authorName || '',
        mediaType: snap.mediaType || 'video',
        platform: snap.platform || 'tiktok',
        images: snap.images || [],
        playUrl: snap.permanentPlayUrl || snap.playUrl,
        coverUrl: snap.permanentCoverUrl || snap.coverUrl,
        permanentPlayUrl: snap.permanentPlayUrl,
        permanentCoverUrl: snap.permanentCoverUrl,
        link: snap.link || '',
        shareUrl: shareCode ? `https://keepclip.vercel.app/share/${shareCode}` : '',
        createdAt: new Date().toISOString(),
      }
      const { put } = await import('@vercel/blob')
      await put(`share/yourcode/${snap.ownerId}/${yourCode}.json`, JSON.stringify(payload), {
        access: 'public',
        contentType: 'application/json',
        token,
        addRandomSuffix: false,
      })
      return res.status(200).json({
        ok: true,
        yourCode,
        shareCode,
        shareUrl: payload.shareUrl,
      })
    }

    return res.status(400).json({ ok: false, error: 'action=create-public|set-yourcode|public|lookup-yourcode' })
  } catch (err) {
    console.error('share api', err)
    const msg = err instanceof Error ? err.message : String(err)
    return res.status(500).json({ ok: false, error: 'Share server error: ' + msg.slice(0, 120) })
  }
}
