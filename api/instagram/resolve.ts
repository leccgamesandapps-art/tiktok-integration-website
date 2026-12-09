import type { VercelRequest, VercelResponse } from '@vercel/node'

/**
 * Instagram link → always a library save (images, videos, or both).
 * Public posts only; stories / private may fail.
 */
export const config = { maxDuration: 60 }

const UA =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36'

function parseIgUrl(raw: string): { ok: true; shortcode: string | null; link: string } | { ok: false; error: string } {
  const value = raw.trim()
  if (!value) return { ok: false, error: 'Paste an Instagram link first.' }
  let url: URL
  try {
    url = new URL(value.startsWith('http') ? value : `https://${value}`)
  } catch {
    return { ok: false, error: 'That is not a valid URL.' }
  }
  const host = url.hostname.replace(/^www\./, '').toLowerCase()
  if (host !== 'instagram.com' && host !== 'instagr.am') {
    return { ok: false, error: 'Use an Instagram post or reel link.' }
  }
  // /p/CODE /reel/CODE /tv/CODE /reels/CODE
  const m = url.pathname.match(/\/(?:p|reel|reels|tv)\/([A-Za-z0-9_-]+)/)
  const shortcode = m ? m[1] : null
  const clean = shortcode
    ? `https://www.instagram.com/${url.pathname.includes('/reel') ? 'reel' : url.pathname.includes('/tv') ? 'tv' : 'p'}/${shortcode}/`
    : url.toString()
  return { ok: true, shortcode, link: clean }
}

function meta(html: string, prop: string): string | null {
  const re1 = new RegExp(`<meta[^>]+property=["']${prop}["'][^>]+content=["']([^"']+)["']`, 'i')
  const re2 = new RegExp(`<meta[^>]+content=["']([^"']+)["'][^>]+property=["']${prop}["']`, 'i')
  const m = html.match(re1) || html.match(re2)
  return m ? m[1].replace(/&amp;/g, '&') : null
}

function collectImages(html: string): string[] {
  const out: string[] = []
  const seen = new Set<string>()
  const push = (u: string | null) => {
    if (!u || seen.has(u)) return
    if (!/^https?:\/\//i.test(u)) return
    // skip tiny icons
    if (/s150x150|s320x320|favicon|sprite/i.test(u)) return
    seen.add(u)
    out.push(u)
  }
  push(meta(html, 'og:image'))
  push(meta(html, 'og:image:secure_url'))
  // display_url style in embedded JSON
  const display = html.matchAll(/"display_url":"(https:[^"\\]+(?:\\u0026[^"\\]*)*)"/g)
  for (const m of display) {
    push(m[1].replace(/\\u0026/g, '&').replace(/\\\//g, '/'))
  }
  const videos = html.matchAll(/"video_url":"(https:[^"\\]+(?:\\u0026[^"\\]*)*)"/g)
  // video handled separately
  void videos
  return out.slice(0, 20)
}

function collectVideo(html: string): string | null {
  const v = meta(html, 'og:video') || meta(html, 'og:video:secure_url')
  if (v) return v
  const m = html.match(/"video_url":"(https:[^"\\]+(?:\\u0026[^"\\]*)*)"/)
  if (m) return m[1].replace(/\\u0026/g, '&').replace(/\\\//g, '/')
  return null
}

export default async function handler(req: VercelRequest, res: VercelResponse) {
  res.setHeader('Access-Control-Allow-Origin', '*')
  if (req.method === 'OPTIONS') return res.status(204).end()

  const urlParam = typeof req.query.url === 'string' ? req.query.url : ''
  const parsed = parseIgUrl(urlParam)
  if (!parsed.ok) return res.status(400).json({ ok: false, error: parsed.error })

  try {
    // 1) oEmbed (caption + thumbnail often works for public posts)
    let caption = ''
    let authorName = ''
    let username = 'instagram'
    let thumb: string | null = null
    try {
      const oe = await fetch(
        `https://api.instagram.com/oembed/?url=${encodeURIComponent(parsed.link)}&omitscript=true`,
        { headers: { 'User-Agent': UA, Accept: 'application/json' } },
      )
      if (oe.ok) {
        const j = (await oe.json()) as {
          title?: string
          author_name?: string
          author_url?: string
          thumbnail_url?: string
        }
        caption = j.title || ''
        authorName = j.author_name || ''
        if (j.author_url) {
          const u = j.author_url.split('/').filter(Boolean).pop()
          if (u) username = u
        }
        thumb = j.thumbnail_url || null
      }
    } catch {
      /* continue */
    }

    // 2) Page scrape for media URLs
    let images: string[] = []
    let playUrl: string | undefined
    try {
      const page = await fetch(parsed.link, {
        headers: {
          'User-Agent': UA,
          Accept: 'text/html,application/xhtml+xml',
        },
        redirect: 'follow',
      })
      const html = await page.text()
      images = collectImages(html)
      playUrl = collectVideo(html) || undefined
      if (!caption) {
        const desc = meta(html, 'og:description') || meta(html, 'twitter:description')
        if (desc) caption = desc.slice(0, 300)
      }
      if (!thumb) thumb = meta(html, 'og:image')
    } catch {
      /* continue */
    }

    if (thumb && !images.includes(thumb)) images.unshift(thumb)
    if (images.length === 0 && !playUrl) {
      return res.status(422).json({
        ok: false,
        error:
          'Could not read media from this Instagram link. Use a public post or reel (not a private account or story).',
      })
    }

    // Instagram saves are ALWAYS a library (user rule)
    const videoId =
      parsed.shortcode ||
      `ig_${Buffer.from(parsed.link).toString('base64url').slice(0, 16)}`

    const video = {
      videoId,
      link: parsed.link,
      caption: caption || 'Instagram post',
      username,
      authorName: authorName || username,
      publishedAt: new Date().toISOString(),
      duration: playUrl ? 1 : 0,
      hue: 280,
      views: 0,
      mediaType: 'library' as const,
      platform: 'instagram' as const,
      images: images.length ? images : playUrl ? [thumb || playUrl] : [],
      playUrl,
      coverUrl: images[0] || thumb || undefined,
      downloadUrl: playUrl,
    }

    return res.status(200).json({ ok: true, video })
  } catch (err) {
    console.error('instagram resolve', err)
    return res.status(500).json({ ok: false, error: 'Server failed to resolve the Instagram link.' })
  }
}
