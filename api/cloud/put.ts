import type { VercelRequest, VercelResponse } from '@vercel/node'

/**
 * Multi-device cloud put.
 * When BLOB_READ_WRITE_TOKEN is set, downloads TikTok media and stores permanent Blob URLs
 * under users/{ownerId}/{videoId}/…
 * Without the token, returns ok:false (client still keeps IndexedDB archive on-device).
 */
export default async function handler(req: VercelRequest, res: VercelResponse) {
  res.setHeader('Access-Control-Allow-Origin', '*')
  res.setHeader('Access-Control-Allow-Methods', 'POST, OPTIONS')
  if (req.method === 'OPTIONS') return res.status(204).end()
  if (req.method !== 'POST') return res.status(405).json({ ok: false, error: 'POST only' })

  const token = process.env.BLOB_READ_WRITE_TOKEN
  if (!token) {
    return res.status(200).json({
      ok: false,
      skipped: true,
      error: 'Server cloud not configured (set BLOB_READ_WRITE_TOKEN on Vercel for multi-device sync). On-device cloud still works.',
    })
  }

  const body = typeof req.body === 'string' ? JSON.parse(req.body) : req.body
  const ownerId = String(body?.ownerId || '')
  const videoId = String(body?.videoId || '')
  const media = body?.media || {}

  if (!ownerId || !videoId) {
    return res.status(400).json({ ok: false, error: 'ownerId and videoId required' })
  }

  try {
    // Dynamic import so local builds without the package still typecheck if missing
    const { put } = await import('@vercel/blob')

    const saved: Record<string, string> = {}

    async function store(part: string, src: string) {
      if (!src || !/^https?:\/\//i.test(src)) return
      const upstream = await fetch(src, {
        headers: {
          'User-Agent':
            'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36',
          Referer: 'https://www.tiktok.com/',
        },
      })
      if (!upstream.ok) return
      const buf = Buffer.from(await upstream.arrayBuffer())
      const contentType = upstream.headers.get('content-type') || 'application/octet-stream'
      const ext = contentType.includes('png')
        ? 'png'
        : contentType.includes('webp')
          ? 'webp'
          : contentType.includes('jpeg') || contentType.includes('jpg')
            ? 'jpg'
            : contentType.includes('mp4') || contentType.includes('video')
              ? 'mp4'
              : 'bin'
      const pathname = `users/${ownerId}/${videoId}/${part}.${ext}`
      const blob = await put(pathname, buf, {
        access: 'public',
        contentType,
        token,
        addRandomSuffix: false,
        allowOverwrite: true,
      })
      saved[part] = blob.url
    }

    if (media.playUrl || media.downloadUrl) {
      await store('video', media.playUrl || media.downloadUrl)
    }
    if (media.coverUrl) await store('cover', media.coverUrl)
    if (Array.isArray(media.images)) {
      for (let i = 0; i < media.images.length; i++) {
        await store(`img_${i}`, media.images[i])
      }
    }

    // Merge into user index
    const indexPath = `users/${ownerId}/index.json`
    let index: { items: Record<string, Record<string, string>> } = { items: {} }
    try {
      const existing = await fetch(`https://blob.vercel-storage.com/${indexPath}`, {
        headers: { Authorization: `Bearer ${token}` },
      })
      // Prefer list via put overwrite of index we rebuild from saved only for this item
    } catch {
      /* new index */
    }
    index.items[videoId] = saved
    const { put: putIndex } = await import('@vercel/blob')
    await putIndex(indexPath, JSON.stringify({ updatedAt: new Date().toISOString(), items: { [videoId]: saved } }), {
      access: 'public',
      contentType: 'application/json',
      token,
      addRandomSuffix: false,
      allowOverwrite: true,
    })

    return res.status(200).json({ ok: true, files: saved })
  } catch (err) {
    console.error('cloud put error', err)
    return res.status(500).json({ ok: false, error: 'Cloud put failed' })
  }
}
