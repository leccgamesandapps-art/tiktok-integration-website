import type { VercelRequest, VercelResponse } from '@vercel/node'

/** List permanent cloud file URLs for one video or all items for a user (when Blob is configured). */
export default async function handler(req: VercelRequest, res: VercelResponse) {
  res.setHeader('Access-Control-Allow-Origin', '*')
  if (req.method === 'OPTIONS') return res.status(204).end()

  const token = process.env.BLOB_READ_WRITE_TOKEN
  if (!token) {
    return res.status(200).json({ ok: false, skipped: true, items: {} })
  }

  const ownerId = String(req.query.ownerId || '')
  const videoId = typeof req.query.videoId === 'string' ? req.query.videoId : ''
  if (!ownerId) return res.status(400).json({ ok: false, error: 'ownerId required' })

  try {
    const { list } = await import('@vercel/blob')
    const prefix = videoId ? `users/${ownerId}/${videoId}/` : `users/${ownerId}/`
    const result = await list({ prefix, token })
    const files: Record<string, string> = {}
    for (const b of result.blobs) {
      const part = b.pathname.split('/').pop() || b.pathname
      files[part] = b.url
    }
    return res.status(200).json({ ok: true, files })
  } catch (err) {
    console.error('cloud get error', err)
    return res.status(500).json({ ok: false, error: 'Cloud get failed' })
  }
}
