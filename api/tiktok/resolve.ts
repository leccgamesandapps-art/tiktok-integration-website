import type { VercelRequest, VercelResponse } from '@vercel/node'

/**
 * One TikTok link → one save:
 * - single video → mediaType "video"
 * - multi photos (and optional video/audio) → mediaType "library"
 *
 * Hardened for:
 * - vt.tiktok.com / vm.tiktok.com short links
 * - photo carousels (5+ images)
 * - intermittent upstream failures (retries)
 */
export const config = {
  maxDuration: 60,
}

const UA =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36'

async function expandShortLink(url: string): Promise<string> {
  try {
    const host = new URL(url).hostname.replace(/^www\./, '').toLowerCase()
    if (host !== 'vt.tiktok.com' && host !== 'vm.tiktok.com') return url

    const controller = new AbortController()
    const t = setTimeout(() => controller.abort(), 12000)
    try {
      const res = await fetch(url, {
        method: 'GET',
        redirect: 'follow',
        signal: controller.signal,
        headers: {
          'User-Agent': UA,
          Accept: 'text/html,application/xhtml+xml',
        },
      })
      if (res.url && res.url.includes('tiktok.com')) return res.url
    } finally {
      clearTimeout(t)
    }
  } catch {
    /* keep original */
  }
  return url
}

async function callTikwm(url: string): Promise<{
  code?: number
  msg?: string
  data?: {
    id?: string
    title?: string
    duration?: number
    play?: string
    hdplay?: string
    wmplay?: string
    cover?: string
    origin_cover?: string
    play_count?: number
    create_time?: number
    images?: string[]
    author?: { unique_id?: string; nickname?: string; avatar?: string }
  }
}> {
  const form = new URLSearchParams({ url, hd: '1' })
  const controller = new AbortController()
  const t = setTimeout(() => controller.abort(), 25000)
  try {
    const upstream = await fetch('https://tikwm.com/api/', {
      method: 'POST',
      signal: controller.signal,
      headers: {
        'Content-Type': 'application/x-www-form-urlencoded; charset=UTF-8',
        Accept: 'application/json',
        'User-Agent': UA,
      },
      body: form.toString(),
    })
    const text = await upstream.text()
    try {
      return JSON.parse(text)
    } catch {
      throw new Error('Upstream returned invalid JSON')
    }
  } finally {
    clearTimeout(t)
  }
}

async function resolveWithRetries(url: string) {
  const expanded = await expandShortLink(url)
  const candidates = expanded !== url ? [expanded, url] : [url]

  let lastErr = 'Could not resolve this TikTok link.'
  for (const candidate of candidates) {
    for (let attempt = 1; attempt <= 3; attempt++) {
      try {
        const json = await callTikwm(candidate)
        if (json.code === 0 && json.data) {
          return { json, resolvedUrl: candidate }
        }
        lastErr = json.msg || lastErr
        // brief backoff
        await new Promise((r) => setTimeout(r, 400 * attempt))
      } catch (e) {
        lastErr = e instanceof Error ? e.message : 'Upstream error'
        await new Promise((r) => setTimeout(r, 500 * attempt))
      }
    }
  }
  throw new Error(lastErr)
}

export default async function handler(req: VercelRequest, res: VercelResponse) {
  res.setHeader('Access-Control-Allow-Origin', '*')
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS')
  if (req.method === 'OPTIONS') return res.status(204).end()

  const url =
    (typeof req.query.url === 'string' ? req.query.url : '') ||
    (typeof req.body?.url === 'string' ? req.body.url : '')

  if (!url || !/tiktok\.com/i.test(url)) {
    return res.status(400).json({ ok: false, error: 'Provide a TikTok URL.' })
  }

  try {
    const { json, resolvedUrl } = await resolveWithRetries(url.trim())
    const d = json.data!

    const imageList = Array.isArray(d.images)
      ? d.images.filter((u) => typeof u === 'string' && /^https?:\/\//i.test(u))
      : []

    // Photo posts often include background music as "play" — only treat real video duration as video
    const rawPlay = d.hdplay || d.play || d.wmplay || ''
    const duration = Math.max(0, Math.round(Number(d.duration) || 0))
    const isLibrary = imageList.length > 0
    // Real video = has play URL and duration > 0, or no images
    const isSingleVideo = !isLibrary && !!rawPlay
    // For libraries, keep playUrl only if there is a real video track (duration > 0)
    const playUrl = isLibrary ? (duration > 0 ? rawPlay : '') : rawPlay

    if (!isLibrary && !isSingleVideo) {
      return res.status(502).json({
        ok: false,
        error: 'No video or images found on this TikTok link.',
      })
    }

    const publishedAt = d.create_time
      ? new Date(d.create_time * 1000).toISOString()
      : new Date().toISOString()

    const mediaType = isLibrary ? 'library' : 'video'
    const username = d.author?.unique_id || 'tiktok'
    const authorName = d.author?.nickname || username

    return res.status(200).json({
      ok: true,
      video: {
        videoId: String(d.id || Date.now()),
        link: resolvedUrl,
        caption: d.title || (isLibrary ? `Photo post · ${imageList.length} images` : 'TikTok video'),
        username,
        authorName,
        publishedAt,
        duration: isLibrary ? duration : Math.max(1, duration || 1),
        views: d.play_count || 0,
        hue: isLibrary ? 280 : 210,
        mediaType,
        images: isLibrary ? imageList : [],
        playUrl: playUrl || '',
        coverUrl: d.origin_cover || d.cover || imageList[0] || '',
        downloadUrl: playUrl || '',
      },
    })
  } catch (err) {
    console.error('resolve error', err)
    const msg = err instanceof Error ? err.message : 'Server failed to resolve the link.'
    // Friendly message for timeouts / transient upstream
    const friendly =
      /abort|timeout|network|fetch|invalid json/i.test(msg)
        ? 'TikTok resolver timed out. Tap Try another link, then paste the same link again.'
        : msg || 'Server failed to resolve the link.'
    return res.status(502).json({ ok: false, error: friendly })
  }
}
