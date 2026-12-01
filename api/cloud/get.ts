import type { VercelRequest, VercelResponse } from '@vercel/node'

/**
 * List permanent cloud file URLs for one video or the full user index.
 * Returns both a flat file map and a structured index so the client
 * can restore the library on any device.
 */
export default async function handler(req: VercelRequest, res: VercelResponse) {
  res.setHeader('Access-Control-Allow-Origin', '*')
  if (req.method === 'OPTIONS') return res.status(204).end()

  const token = process.env.BLOB_READ_WRITE_TOKEN
  if (!token) {
    return res.status(200).json({ ok: false, skipped: true, files: {}, index: {} })
  }

  const ownerId = String(req.query.ownerId || '')
  const videoId = typeof req.query.videoId === 'string' ? req.query.videoId : ''
  if (!ownerId) return res.status(400).json({ ok: false, error: 'ownerId required' })

  try {
    const { list } = await import('@vercel/blob')

    // Prefer the merged index.json when present
    let index: Record<string, Record<string, string>> = {}
    try {
      const indexUrl = `https://blob.vercel-storage.com/users/${ownerId}/index.json`
      const indexRes = await fetch(indexUrl, {
        headers: { Authorization: `Bearer ${token}` },
      })
      if (indexRes.ok) {
        const parsed = (await indexRes.json()) as {
          items?: Record<string, Record<string, string>>
        }
        if (parsed?.items) index = parsed.items
      }
    } catch {
      /* rebuild from list below */
    }

    // Always list blobs so we can fill gaps / return current files
    const prefix = videoId ? `users/${ownerId}/${videoId}/` : `users/${ownerId}/`
    const result = await list({ prefix, token })
    const files: Record<string, string> = {}

    for (const b of result.blobs) {
      const segs = b.pathname.split('/')
      const file = segs[segs.length - 1]
      if (file === 'index.json') continue
      files[file] = b.url

      // Also keep index in sync
      if (segs.length >= 4) {
        const vid = segs[2]
        if (!index[vid]) index[vid] = {}
        index[vid][file] = b.url
      }
    }

    // If a specific videoId was requested, narrow the index
    if (videoId) {
      return res.status(200).json({
        ok: true,
        files,
        index: { [videoId]: index[videoId] || files },
      })
    }

    return res.status(200).json({ ok: true, files, index })
  } catch (err) {
    console.error('cloud get error', err)
    return res.status(500).json({ ok: false, error: 'Cloud get failed' })
  }
}
