import type { VercelRequest, VercelResponse } from '@vercel/node'

/**
 * Instagram + Threads resolver (one function to stay under Hobby limit).
 * ?platform=instagram|threads&url=
 * Always returns mediaType library.
 */
export const config = { maxDuration: 60 }

const UA =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36'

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

function parseIg(raw: string) {
  const value = raw.trim()
  if (!value) return { ok: false as const, error: 'Paste an Instagram link first.' }
  let url: URL
  try {
    url = new URL(value.startsWith('http') ? value : `https://${value}`)
  } catch {
    return { ok: false as const, error: 'That is not a valid URL.' }
  }
  const host = url.hostname.replace(/^www\./, '').toLowerCase()
  if (host !== 'instagram.com' && host !== 'instagr.am') {
    return { ok: false as const, error: 'Use an Instagram post or reel link.' }
  }
  const m = url.pathname.match(/\/(?:p|reel|reels|tv|share)\/([A-Za-z0-9_-]+)/)
  const shortcode = m ? m[1] : null
  const kind = url.pathname.includes('/reel') ? 'reel' : url.pathname.includes('/tv') ? 'tv' : url.pathname.includes('/share') ? 'share' : 'p'
  const link = shortcode ? `https://www.instagram.com/${kind}/${shortcode}/` : url.toString()
  return { ok: true as const, shortcode, username: null as string | null, link, platform: 'instagram' as const }
}

function parseThreads(raw: string) {
  const value = raw.trim()
  if (!value) return { ok: false as const, error: 'Paste a Threads link first.' }
  let url: URL
  try {
    url = new URL(value.startsWith('http') ? value : `https://${value}`)
  } catch {
    return { ok: false as const, error: 'That is not a valid URL.' }
  }
  const host = url.hostname.replace(/^www\./, '').toLowerCase()
  if (host !== 'threads.net' && host !== 'threads.com') {
    return { ok: false as const, error: 'Use a Threads post link (threads.net).' }
  }
  const mPost = url.pathname.match(/\/@([^/]+)\/post\/([A-Za-z0-9_-]+)/)
  if (mPost) {
    return {
      ok: true as const,
      username: mPost[1],
      shortcode: mPost[2],
      link: `https://www.threads.net/@${mPost[1]}/post/${mPost[2]}`,
      platform: 'threads' as const,
    }
  }
  const mT = url.pathname.match(/\/t\/([A-Za-z0-9_-]+)/)
  if (mT) {
    return {
      ok: true as const,
      username: null as string | null,
      shortcode: mT[1],
      link: `https://www.threads.net/t/${mT[1]}`,
      platform: 'threads' as const,
    }
  }
  const mShare = url.pathname.match(/\/share\/([A-Za-z0-9_-]+)/)
  if (mShare) {
    return {
      ok: true as const,
      username: null as string | null,
      shortcode: mShare[1],
      link: `https://www.threads.net/share/${mShare[1]}`,
      platform: 'threads' as const,
    }
  }
  return { ok: false as const, error: 'Use a public Threads /@user/post/…, /t/…, or /share/… link.' }
}

export default async function handler(req: VercelRequest, res: VercelResponse) {
  res.setHeader('Access-Control-Allow-Origin', '*')
  if (req.method === 'OPTIONS') return res.status(204).end()

  const urlParam = typeof req.query.url === 'string' ? req.query.url : ''
  let platform = typeof req.query.platform === 'string' ? req.query.platform.toLowerCase() : ''
  if (!platform) {
    if (/threads\.net|threads\.com/i.test(urlParam)) platform = 'threads'
    else platform = 'instagram'
  }

  const parsed = platform === 'threads' ? parseThreads(urlParam) : parseIg(urlParam)
  if (!parsed.ok) return res.status(400).json({ ok: false, error: parsed.error })

  try {
    let caption = ''
    let authorName = ''
    let username = parsed.username || (platform === 'threads' ? 'threads' : 'instagram')
    let thumb: string | null = null
    let images: string[] = []
    let playUrl: string | undefined

    if (platform === 'instagram') {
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
    }

    const page = await fetch(parsed.link, {
      headers: { 'User-Agent': UA, Accept: 'text/html,application/xhtml+xml' },
      redirect: 'follow',
    })
    const html = await page.text()
    images = collectImages(html)
    playUrl = collectVideo(html) || undefined
    if (!caption) {
      caption = meta(html, 'og:description') || meta(html, 'twitter:description') || meta(html, 'og:title') || ''
    }
    if (!thumb) thumb = meta(html, 'og:image')
    if (thumb && !images.includes(thumb)) images.unshift(thumb)

    if (!parsed.username) {
      const title = meta(html, 'og:title') || ''
      const um = title.match(/^(@?[\w.]+)/)
      if (um) username = um[1].replace(/^@/, '')
    }
    authorName = authorName || username

    if (images.length === 0 && !playUrl) {
      return res.status(422).json({
        ok: false,
        error: `Could not read media from this ${platform === 'threads' ? 'Threads' : 'Instagram'} link. Use a public post with photos or video.`,
      })
    }

    const prefix = platform === 'threads' ? 'th_' : 'ig_'
    const videoId =
      parsed.shortcode || `${prefix}${Buffer.from(parsed.link).toString('base64url').slice(0, 16)}`

    const video = {
      videoId,
      link: parsed.link,
      caption: (caption || (platform === 'threads' ? 'Threads post' : 'Instagram post')).slice(0, 500),
      username,
      authorName,
      publishedAt: new Date().toISOString(),
      duration: playUrl ? 1 : 0,
      hue: platform === 'threads' ? 220 : 280,
      views: 0,
      mediaType: 'library' as const,
      platform,
      images: images.length ? images : playUrl ? [thumb || playUrl] : [],
      playUrl,
      coverUrl: images[0] || thumb || undefined,
      downloadUrl: playUrl,
    }

    return res.status(200).json({ ok: true, video })
  } catch (err) {
    console.error('social resolve', err)
    return res.status(500).json({ ok: false, error: 'Server failed to resolve the link.' })
  }
}
