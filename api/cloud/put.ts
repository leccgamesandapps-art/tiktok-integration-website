import type { VercelRequest, VercelResponse } from '@vercel/node'

/**
 * Permanent cloud put (Google-Drive style).
 * Stores real media bytes under users/{ownerId}/{videoId}/…
 * and merges full save metadata into users/{ownerId}/index.json
 * so libraries never vanish across days/devices.
 */
export const config = { maxDuration: 60 }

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

    function refererFor(src: string): string {
      if (/cdninstagram|instagram\.com|fbcdn/i.test(src)) return 'https://www.instagram.com/'
      if (/threads\.net|threads\.com/i.test(src)) return 'https://www.threads.net/'
      if (/tiktokcdn|tiktok\.com|musical\.ly/i.test(src)) return 'https://www.tiktok.com/'
      return 'https://www.google.com/'
    }

    async function store(part: string, src: string) {
      if (!src || !/^https?:\/\//i.test(src)) return
      if (src.includes('blob.vercel-storage.com') || src.includes('public.blob.vercel-storage.com')) {
        saved[part] = src
        return
      }
      const upstream = await fetch(src, {
        headers: {
          'User-Agent':
            'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Mobile/15E148 Safari/604.1',
          Referer: refererFor(src),
          Accept: 'image/avif,image/webp,image/apng,image/*,*/*;q=0.8',
        },
      })
      if (!upstream.ok) {
        console.warn('cloud store fetch failed', part, upstream.status, src.slice(0, 80))
        return
      }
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
      })
      saved[part] = blob.url
    }

    if (media.playUrl || media.downloadUrl) {
      await store('video', media.playUrl || media.downloadUrl)
    }
    if (media.coverUrl) await store('cover', media.coverUrl)
    if (Array.isArray(media.images)) {
      // Archive every carousel slide (cap 20)
      const imgs = media.images.slice(0, 20)
      for (let i = 0; i < imgs.length; i++) {
        await store(`img_${i}`, imgs[i])
      }
    }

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
    })

    return res.status(200).json({ ok: true, files: saved, item: items[videoId], index: items })
  } catch (err) {
    console.error('cloud put error', err)
    return res.status(500).json({ ok: false, error: 'Cloud put failed' })
  }
}
