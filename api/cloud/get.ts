import type { VercelRequest, VercelResponse } from '@vercel/node'

/** List permanent cloud files + metadata for a user (or one video). */
export default async function handler(req: VercelRequest, res: VercelResponse) {
  res.setHeader('Access-Control-Allow-Origin', '*')
  if (req.method === 'OPTIONS') return res.status(204).end()

  const token = process.env.CLOUD_READ_WRITE_TOKEN || process.env.BLOB_READ_WRITE_TOKEN
  if (!token) {
    return res.status(200).json({ ok: false, skipped: true, files: {}, index: {}, items: {} })
  }

  const ownerId = String(req.query.ownerId || '')
  const videoId = typeof req.query.videoId === 'string' ? req.query.videoId : ''
  if (!ownerId) return res.status(400).json({ ok: false, error: 'ownerId required' })

  try {
    const { list } = await import('@vercel/blob')

    type IndexItem = {
      files: Record<string, string>
      meta?: Record<string, unknown>
      updatedAt?: string
    }
    let items: Record<string, IndexItem> = {}

    // Try index.json first (has metadata)
    try {
      const listedIdx = await list({ prefix: `users/${ownerId}/index.json`, token })
      const idxBlob = listedIdx.blobs.find((b) => b.pathname.endsWith('index.json'))
      if (idxBlob?.url) {
        const indexRes = await fetch(idxBlob.url)
        if (indexRes.ok) {
          const data = await indexRes.json()
          if (data?.items && typeof data.items === 'object') {
            items = data.items
          }
        }
      }
    } catch {
      /* ignore */
    }

    // Always list blobs to fill gaps
    const prefix = videoId ? `users/${ownerId}/${videoId}/` : `users/${ownerId}/`
    const result = await list({ prefix, token })

    const files: Record<string, string> = {}
    for (const b of result.blobs) {
      const segs = b.pathname.split('/')
      if (segs.length < 4) continue
      const vid = segs[2]
      const file = segs[3]
      if (file === 'index.json') continue
      if (videoId && vid !== videoId) continue
      const part = file.replace(/\.[^.]+$/, '')
      if (!items[vid]) items[vid] = { files: {}, updatedAt: new Date().toISOString() }
      items[vid].files[part] = b.url
      items[vid].files[file] = b.url
      const key = videoId ? file : `${vid}/${file}`
      files[key] = b.url
      files[videoId ? part : `${vid}/${part}`] = b.url
    }

    // Flat index of part->url for one video, or nested for all
    const index: Record<string, Record<string, string>> = {}
    for (const [vid, item] of Object.entries(items)) {
      index[vid] = item.files || {}
    }

    if (videoId && items[videoId]) {
      return res.status(200).json({
        ok: true,
        files: items[videoId].files || files,
        meta: items[videoId].meta || null,
        index,
        items,
      })
    }

    return res.status(200).json({ ok: true, files, index, items })
  } catch (err) {
    console.error('cloud get error', err)
    return res.status(500).json({ ok: false, error: 'Cloud get failed', files: {}, index: {}, items: {} })
  }
}
