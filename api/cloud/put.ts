import type { VercelRequest, VercelResponse } from '@vercel/node'

/**
 * Permanent cloud put (Google-Drive style).
 * Stores real media bytes under users/{ownerId}/{videoId}/…
 * and merges full save metadata into users/{ownerId}/index.json
 * so libraries never vanish across days/devices.
 */
export default async function handler(req: VercelRequest, res: VercelResponse) {
  res.setHeader('Access-Control-Allow-Origin', '*')
  res.setHeader('Access-Control-Allow-Methods', 'POST, OPTIONS')
  if (req.method === 'OPTIONS') return res.status(204).end()
  if (req.method !== 'POST') return res.status(405).json({ ok: false, error: 'POST only' })

  const token = process.env.CLOUD_READ_WRITE_TOKEN || process.env.BLOB_READ_WRITE_TOKEN
  if (!token) {
    return res.status(200).json({
      ok: false,
      skipped: true,
      error: 'CLOUD_READ_WRITE_TOKEN not set on Vercel',
    })
  }

  const body = typeof req.body === 'string' ? JSON.parse(req.body) : req.body
  const ownerId = String(body?.ownerId || '')
  const videoId = String(body?.videoId || '')
  const media = body?.media || {}
  const meta = body?.meta || null

  if (!ownerId || !videoId) {
    return res.status(400).json({ ok: false, error: 'ownerId and videoId required' })
  }

  try {
    const { put, list } = await import('@vercel/blob')
    const saved: Record<string, string> = {}

    async function store(part: string, src: string) {
      if (!src || !/^https?:\/\//i.test(src)) return
      // Skip already-permanent vercel blob urls (no re-download)
      if (src.includes('blob.vercel-storage.com') || src.includes('public.blob.vercel-storage.com')) {
        saved[part] = src
        return
      }
      const upstream = await fetch(src, {
        headers: {
          'User-Agent':
            'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36',
          Referer: 'https://www.tiktok.com/',
          Accept: '*/*',
        },
      })
      if (!upstream.ok) return
      const buf = Buffer.from(await upstream.arrayBuffer())
      if (!buf.length) return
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

    // Rebuild index from listed blobs + metadata
    type IndexItem = {
      files: Record<string, string>
      meta?: Record<string, unknown>
      updatedAt: string
    }
    const indexPath = `users/${ownerId}/index.json`
    let items: Record<string, IndexItem> = {}

    try {
      const listed = await list({ prefix: `users/${ownerId}/`, token })
      for (const b of listed.blobs) {
        const segs = b.pathname.split('/')
        if (segs.length < 4) continue
        const vid = segs[2]
        const file = segs[3]
        if (file === 'index.json') continue
        if (!items[vid]) items[vid] = { files: {}, updatedAt: new Date().toISOString() }
        const part = file.replace(/\.[^.]+$/, '')
        items[vid].files[part] = b.url
        items[vid].files[file] = b.url
      }
    } catch {
      /* continue with empty */
    }

    // Apply just-saved files
    const prev = items[videoId] || { files: {}, updatedAt: new Date().toISOString() }
    const files = { ...prev.files }
    for (const [part, url] of Object.entries(saved)) {
      files[part] = url
    }
    items[videoId] = {
      files,
      meta: meta || prev.meta || undefined,
      updatedAt: new Date().toISOString(),
    }

    const index = { version: 2, updatedAt: new Date().toISOString(), items }
    await put(indexPath, JSON.stringify(index), {
      access: 'public',
      contentType: 'application/json',
      token,
      addRandomSuffix: false,
      allowOverwrite: true,
    })

    return res.status(200).json({ ok: true, files: saved, item: items[videoId], index: items })
  } catch (err) {
    console.error('cloud put error', err)
    return res.status(500).json({ ok: false, error: 'Cloud put failed' })
  }
}
