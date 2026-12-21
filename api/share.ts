import type { VercelRequest, VercelResponse } from '@vercel/node'

/**
 * Share API — permanent YourCode per account + public share links.
 * Share links work on keepclip.vercel.app and keepclip.duckdns.org.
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

function requestHost(req: VercelRequest): string {
  const xf = String(req.headers['x-forwarded-host'] || req.headers.host || '')
  return xf.split(',')[0].trim().toLowerCase().replace(/:\d+$/, '')
}

/** Prefer the host the user is on; always include both public domains. */
function shareUrlsFor(code: string, req?: VercelRequest) {
  const c = String(code || '').trim().toLowerCase()
  const vercel = `https://keepclip.vercel.app/share/${c}`
  const duckdns = `https://keepclip.duckdns.org/share/${c}`
  const host = req ? requestHost(req) : ''
  let primary = vercel
  if (host.includes('duckdns')) primary = duckdns
  else if (host.includes('vercel.app') || host === 'keepclip.vercel.app') primary = vercel
  else if (host && !host.includes('localhost')) primary = `https://${host}/share/${c}`
  return { shareUrl: primary, shareUrls: { current: primary, vercel, duckdns } }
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
  ownerDisplayName?: string
  ownerDiscordUsername?: string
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
    if (action === 'public' || (req.method === 'GET' && req.query.code && !action)) {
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

    if (action === 'by-video') {
      const ownerId = String(req.query.ownerId || '').trim()
      const videoId = String(req.query.videoId || '').trim()
      if (!ownerId || !videoId) {
        return res.status(400).json({ ok: false, error: 'ownerId and videoId required' })
      }
      const { list } = await import('@vercel/blob')
      let shareCode = ''
      let shareUrl = ''
      try {
        const byVid = await list({ prefix: `share/by-video/${ownerId}/${videoId}.json`, token })
        if (byVid.blobs[0]?.url) {
          const j = await (await fetch(byVid.blobs[0].url)).json()
          shareCode = j.shareCode || ''
          if (shareCode) shareUrl = shareUrlsFor(shareCode, req).shareUrl
        }
      } catch {
        /* ignore */
      }
      let yourCode = ''
      let permanent = false
      try {
        const ycList = await list({ prefix: `share/yourcode/${ownerId}/`, token })
        for (const b of ycList.blobs) {
          if (!b.url || !b.pathname.endsWith('.json')) continue
          try {
            const item = await (await fetch(b.url)).json()
            if (item.videoId === videoId && item.yourCode) {
              yourCode = item.yourCode
              permanent = true
              if (item.shareCode) {
                shareCode = item.shareCode
                shareUrl = shareUrlsFor(item.shareCode, req).shareUrl
              }
              break
            }
          } catch {
            /* continue */
          }
        }
      } catch {
        /* ignore */
      }
      const urls = shareCode ? shareUrlsFor(shareCode, req) : { shareUrl: shareUrl || '', shareUrls: { current: '', vercel: '', duckdns: '' } }
      return res.status(200).json({
        ok: true,
        permanent,
        yourCode,
        shareCode,
        shareUrl: shareUrl || urls.shareUrl,
        shareUrls: urls.shareUrls,
      })
    }

    if (req.method !== 'POST') return res.status(405).json({ ok: false, error: 'POST required' })
    const body = typeof req.body === 'string' ? JSON.parse(req.body) : req.body || {}

    if (action === 'remove-yourcode') {
      const ownerId = String(body.ownerId || '').trim()
      const videoId = String(body.videoId || '').trim()
      const yourCode = normalizeYourCode(body.yourCode || '')
      if (!ownerId || !yourCode) {
        return res.status(400).json({ ok: false, error: 'ownerId and yourCode required' })
      }
      const { list, del, put } = await import('@vercel/blob')
      const listed = await list({ prefix: `share/yourcode/${ownerId}/${yourCode}.json`, token })
      const blob = listed.blobs[0]
      let shareCode = ''
      if (blob?.url) {
        try {
          const item = await (await fetch(blob.url)).json()
          shareCode = item.shareCode || ''
          if (item.videoId && videoId && item.videoId !== videoId) {
            return res.status(403).json({ ok: false, error: 'YourCode does not belong to this save' })
          }
        } catch {
          /* ignore */
        }
        await del(blob.url, { token })
      }
      if (videoId) {
        try {
          const byVid = await list({ prefix: `share/by-video/${ownerId}/${videoId}.json`, token })
          for (const b of byVid.blobs) {
            if (b.url) await del(b.url, { token })
          }
        } catch {
          /* ignore */
        }
      }
      if (shareCode) {
        try {
          const pub = await list({ prefix: `share/public/${shareCode}.json`, token })
          for (const b of pub.blobs) {
            if (b.url) await del(b.url, { token })
          }
        } catch {
          /* ignore */
        }
      }
      void put
      return res.status(200).json({ ok: true, removed: true, yourCode })
    }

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
      await put(`share/by-video/${snap.ownerId}/${snap.videoId}.json`, JSON.stringify({ shareCode }), {
        access: 'public',
        contentType: 'application/json',
        token,
        addRandomSuffix: false,
      })
      const urls = shareUrlsFor(shareCode, req)
      return res.status(200).json({
        ok: true,
        shareCode,
        url: urls.shareUrl,
        shareUrl: urls.shareUrl,
        shareUrls: urls.shareUrls,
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

      const { list, put } = await import('@vercel/blob')
      const ownerDiscordUsername = snap.ownerDiscordUsername || ''

      try {
        const listed = await list({
          prefix: `share/yourcode/${snap.ownerId}/${yourCode}.json`,
          token,
        })
        if (listed.blobs[0]?.url) {
          const existing = await (await fetch(listed.blobs[0].url)).json()
          if (existing.videoId && existing.videoId !== snap.videoId) {
            return res.status(409).json({
              ok: false,
              error: 'This YourCode is already used on another saved item in this account',
            })
          }
        }
      } catch {
        /* ignore */
      }

      let shareCode = ''
      try {
        const existing = await list({ prefix: `share/by-video/${snap.ownerId}/${snap.videoId}.json`, token })
        if (existing.blobs[0]?.url) {
          const j = await (await fetch(existing.blobs[0].url)).json()
          shareCode = j.shareCode || ''
        }
      } catch {
        /* ignore */
      }

      const ownerDisplayName = snap.ownerDisplayName || snap.authorName || snap.username || ''
      const publicPayload = {
        shareCode: shareCode || randomCode(12),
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
        yourCode,
        ownerDisplayName,
        ownerDiscordUsername,
        createdAt: new Date().toISOString(),
        kind: 'public' as const,
        permanent: true,
      }
      shareCode = publicPayload.shareCode

      await put(`share/public/${shareCode}.json`, JSON.stringify(publicPayload), {
        access: 'public',
        contentType: 'application/json',
        token,
        addRandomSuffix: false,
      })
      await put(`share/by-video/${snap.ownerId}/${snap.videoId}.json`, JSON.stringify({ shareCode, yourCode }), {
        access: 'public',
        contentType: 'application/json',
        token,
        addRandomSuffix: false,
      })

      const urls = shareUrlsFor(shareCode, req)
      const payload = {
        ...publicPayload,
        shareUrl: urls.shareUrl,
        shareUrls: urls.shareUrls,
      }
      await put(`share/yourcode/${snap.ownerId}/${yourCode}.json`, JSON.stringify(payload), {
        access: 'public',
        contentType: 'application/json',
        token,
        addRandomSuffix: false,
      })
      return res.status(200).json({
        ok: true,
        permanent: true,
        yourCode,
        shareCode,
        shareUrl: urls.shareUrl,
        shareUrls: urls.shareUrls,
      })
    }

    return res.status(400).json({
      ok: false,
      error: 'action=create-public|set-yourcode|remove-yourcode|public|lookup-yourcode|by-video',
    })
  } catch (err) {
    console.error('share api', err)
    const msg = err instanceof Error ? err.message : String(err)
    return res.status(500).json({ ok: false, error: 'Share server error: ' + msg.slice(0, 120) })
  }
}
