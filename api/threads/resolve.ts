import type { VercelRequest, VercelResponse } from '@vercel/node'

/**
 * Threads link → always a library save (images, videos, or both).
 * Public posts only.
 */
export const config = { maxDuration: 60 }

const UA =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36'

function parseThreadsUrl(
  raw: string,
): { ok: true; shortcode: string | null; username: string | null; link: string } | { ok: false; error: string } {
  const value = raw.trim()
  if (!value) return { ok: false, error: 'Paste a Threads link first.' }
  let url: URL
  try {
    url = new URL(value.startsWith('http') ? value : `https://${value}`)
  } catch {
    return { ok: false, error: 'That is not a valid URL.' }
  }
  const host = url.hostname.replace(/^www\./, '').toLowerCase()
  if (host !== 'threads.net' && host !== 'threads.com') {
    return { ok: false, error: 'Use a Threads post link (threads.net).' }
  }
  // /@user/post/CODE  or  /t/CODE
  const mPost = url.pathname.match(/\/@([^/]+)\/post\/([A-Za-z0-9_-]+)/)
  if (mPost) {
    return {
      ok: true,
      username: mPost[1],
      shortcode: mPost[2],
      link: `https://www.threads.net/@${mPost[1]}/post/${mPost[2]}`,
    }
  }
  const mT = url.pathname.match(/\/t\/([A-Za-z0-9_-]+)/)
  if (mT) {
    return {
      ok: true,
      username: null,
      shortcode: mT[1],
      link: `https://www.threads.net/t/${mT[1]}`,
    }
  }
  return { ok: false, error: 'Use a public Threads post link (/@user/post/… or /t/…).' }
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
    if (/s150x150|s320x320|favicon|sprite/i.test(u)) return
    seen.add(u)
    out.push(u)
  }
  push(meta(html, 'og:image'))
  push(meta(html, 'og:image:secure_url'))
  push(meta(html, 'twitter:image'))
  for (const m of html.matchAll(/"display_url":"(https:[^"\\]+(?:\\u0026[^"\\]*)*)"/g)) {
    push(m[1].replace(/\\u0026/g, '&').replace(/\\\//g, '/'))
  }
  for (const m of html.matchAll(/"image_versions2"[\s\S]{0,400}?"url":"(https:[^"\\]+)/g)) {
    push(m[1].replace(/\\u0026/g, '&').replace(/\\\//g, '/'))
  }
  return out.slice(0, 20)
}

function collectVideo(html: string): string | null {
  const v = meta(html, 'og:video') || meta(html, 'og:video:secure_url')
  if (v) return v
  const m = html.match(/"video_versions"[\s\S]{0,300}?"url":"(https:[^"\\]+)/)
  if (m) return m[1].replace(/\\u0026/g, '&').replace(/\\\//g, '/')
  const m2 = html.match(/"video_url":"(https:[^"\\]+(?:\\u0026[^"\\]*)*)"/)
  if (m2) return m2[1].replace(/\\u0026/g, '&').replace(/\\\//g, '/')
  return null
}

export default async function handler(req: VercelRequest, res: VercelResponse) {
  res.setHeader('Access-Control-Allow-Origin', '*')
  if (req.method === 'OPTIONS') return res.status(204).end()

  const urlParam = typeof req.query.url === 'string' ? req.query.url : ''
  const parsed = parseThreadsUrl(urlParam)
  if (!parsed.ok) return res.status(400).json({ ok: false, error: parsed.error })

  try {
    let caption = ''
    let authorName = ''
    let username = parsed.username || 'threads'
    let thumb: string | null = null
    let images: string[] = []
    let playUrl: string | undefined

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
    caption =
      meta(html, 'og:description') ||
      meta(html, 'twitter:description') ||
      meta(html, 'og:title') ||
      ''
    thumb = meta(html, 'og:image') || meta(html, 'twitter:image')
    if (thumb && !images.includes(thumb)) images.unshift(thumb)

    // username from og:title often "user on Threads"
    const title = meta(html, 'og:title') || ''
    const um = title.match(/^(@?[\w.]+)/)
    if (um && !parsed.username) username = um[1].replace(/^@/, '')
    authorName = username

    if (images.length === 0 && !playUrl) {
      return res.status(422).json({
        ok: false,
        error: 'Could not read media from this Threads link. Use a public post with photos or video.',
      })
    }

    const videoId =
      parsed.shortcode || `th_${Buffer.from(parsed.link).toString('base64url').slice(0, 16)}`

    const video = {
      videoId,
      link: parsed.link,
      caption: (caption || 'Threads post').slice(0, 500),
      username,
      authorName,
      publishedAt: new Date().toISOString(),
      duration: playUrl ? 1 : 0,
      hue: 220,
      views: 0,
      mediaType: 'library' as const,
      platform: 'threads' as const,
      images: images.length ? images : playUrl ? [thumb || playUrl] : [],
      playUrl,
      coverUrl: images[0] || thumb || undefined,
      downloadUrl: playUrl,
    }

    return res.status(200).json({ ok: true, video })
  } catch (err) {
    console.error('threads resolve', err)
    return res.status(500).json({ ok: false, error: 'Server failed to resolve the Threads link.' })
  }
}
