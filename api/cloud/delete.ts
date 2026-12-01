import type { VercelRequest, VercelResponse } from '@vercel/node'

/**
 * Explicit user delete only – never auto-expire.
 * Removes all blobs under users/{ownerId}/{videoId}/ and updates the index.
 */
export default async function handler(req: VercelRequest, res: VercelResponse) {
  res.setHeader('Access-Control-Allow-Origin', '*')
  res.setHeader('Access-Control-Allow-Methods', 'POST, OPTIONS')
  if (req.method === 'OPTIONS') return res.status(204).end()
  if (req.method !== 'POST') return res.status(405).json({ ok: false, error: 'POST only' })

  const token = process.env.CLOUD_READ_WRITE_TOKEN || process.env.BLOB_READ_WRITE_TOKEN
  if (!token) {
    return res.status(200).json({ ok: true, skipped: true })
  }

  const body = typeof req.body === 'string' ? JSON.parse(req.body) : req.body
  const ownerId = String(body?.ownerId || '')
  const videoId = String(body?.videoId || '')
  if (!ownerId || !videoId) {
    return res.status(400).json({ ok: false, error: 'ownerId and videoId required' })
  }

  try {
    const { list, del, put } = await import('@vercel/blob')

    const prefix = `users/${ownerId}/${videoId}/`
    const listed = await list({ prefix, token })
    const urls = listed.blobs.map((b) => b.url)
    if (urls.length) {
      await del(urls, { token })
    }

    // Rebuild index without this videoId
    const indexPath = `users/${ownerId}/index.json`
    try {
      const all = await list({ prefix: `users/${ownerId}/`, token })
      const rebuilt: Record<string, Record<string, string>> = {}
      for (const b of all.blobs) {
        const segs = b.pathname.split('/')
        if (segs.length < 4) continue
        const vid = segs[2]
        const file = segs[3]
        if (file === 'index.json' || vid === videoId) continue
        if (!rebuilt[vid]) rebuilt[vid] = {}
        rebuilt[vid][file] = b.url
      }
      await put(
        indexPath,
        JSON.stringify({ updatedAt: new Date().toISOString(), items: rebuilt }),
        {
          access: 'public',
          contentType: 'application/json',
          token,
          addRandomSuffix: false,
          allowOverwrite: true,
        }
      )
    } catch {
      /* index update best-effort */
    }

    return res.status(200).json({ ok: true, deleted: urls.length })
  } catch (err) {
    console.error('cloud delete error', err)
    return res.status(500).json({ ok: false, error: 'Cloud delete failed' })
  }
}
