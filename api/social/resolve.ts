import type { VercelRequest, VercelResponse } from '@vercel/node'

/**
 * Instagram + Threads resolver (one function under Hobby limit).
 * ?platform=instagram|threads&url=
 * Always returns mediaType library (images, video, or both).
 * Supports /p/, /reel/, /tv/, /share/, /@user/post/, /t/ links.
 */
export const config = { maxDuration: 60 }

const UA =
  'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Mobile/15E148 Safari/604.1'

function meta(html: string, prop: string): string | null {
  const re1 = new RegExp(
    `<meta[^>]+property=[\"']${prop}[\"'][^>]+content=[\"']([^\"']+)[\"']`,
    'i',
  )
  const re2 = new RegExp(
    `<meta[^>]+content=[\"']([^\"']+)[\"'][^>]+property=[\"']${prop}[\"']`,
    'i',
  )
  const m = html.match(re1) || html.match(re2)
  return m ? decodeHtml(m[1]) : null
}

function decodeHtml(s: string): string {
  return s
    .replace(/&/g, '&')
    .replace(/&#064;/g, '@')
    .replace(/"/g, '"')
    .replace(/&#x27;/g, "'")
    .replace(/\\u0026/g, '&')
    .replace(/\\\//g, '/')
}

function collectImages(html: string): string[] {
  const out: string[] = []
  const seen = new Set<string>()
  const push = (u: string | null | undefined) => {
    if (!u) return
    u = decodeHtml(u)
    if (!/^https?:\/\//i.test(u)) return
    if (/s150x150|s320x320|favicon|sprite|rsrc\.php|\\.css|\\.js/i.test(u)) return
    if (seen.has(u)) return
    seen.add(u)
    out.push(u)
  }
  push(meta(html, 'og:image'))
  push(meta(html, 'og:image:secure_url'))
  push(meta(html, 'twitter:image'))
  for (const m of html.matchAll(/\"display_url\"\\s*:\\s*\"(https:[^\"\\\\]+(?:\\\\u0026[^\"\\\\]*)*)\"/g)) {
    push(m[1])
  }
  for (const m of html.matchAll(/\"image_versions2\"[\\s\\S]{0,500}?\"url\"\\s*:\\s*\"(https:[^\"\\\\]+)/g)) {
    push(m[1])
  }
  // embed / page img tags (scontent CDN)
  for (const m of html.matchAll(/<img[^>]+src=[\"'](https:\/\/scontent[^\"']+)[\"']/gi)) {
    push(m[1])
  }
  for (const m of html.matchAll(/content=[\"'](https:\/\/scontent[^\"']+)[\"']/gi)) {
    push(m[1])
  }
  return out.slice(0, 20)
}

function collectVideo(html: string): string | null {
  const v = meta(html, 'og:video') || meta(html, 'og:video:secure_url')
  if (v) return v
  const m = html.match(/\"video_versions\"[\\s\\S]{0,300}?\"url\"\\s*:\\s*\"(https:[^\"\\\\]+)/)
  if (m) return decodeHtml(m[1])
  const m2 = html.match(/\"video_url\"\\s*:\\s*\"(https:[^\"\\\\]+(?:\\\\u0026[^\"\\\\]*)*)\"/)
  if (m2) return decodeHtml(m2[1])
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
  if (!shortcode) {
    return { ok: false as const, error: 'Use a public Instagram /p/, /reel/, /tv/, or /share/ link.' }
  }
  const kind = url.pathname.includes('/reel')
    ? 'reel'
    : url.pathname.includes('/tv')
      ? 'tv'
      : url.pathname.includes('/share')
        ? 'share'
        : 'p'
  // Canonical post URL works best for oembed + media endpoint
  const link =
    kind === 'share'
      ? `https://www.instagram.com/p/${shortcode}/`
      : `https://www.instagram.com/${kind}/${shortcode}/`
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
    return { ok: false as const, error: 'Use a Threads post link (threads.net or threads.com).' }
  }
  const mPost = url.pathname.match(/\/@([^/]+)\/post\/([A-Za-z0-9_-]+)/)
  if (mPost) {
    return {
      ok: true as const,
      username: mPost[1],
      shortcode: mPost[2],
      // threads.net follows redirects more reliably for scrapers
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
      // share on threads.net redirects to the real /@user/post/ page with og:image
      link: `https://www.threads.net/share/${mShare[1]}`,
      platform: 'threads' as const,
    }
  }
  return {
    ok: false as const,
    error: 'Use a public Threads /@user/post/…, /t/…, or /share/… link.',
  }
}

async function fetchHtml(url: string): Promise<{ finalUrl: string; html: string }> {
  const res = await fetch(url, {
    headers: {
      'User-Agent': UA,
      Accept: 'text/html,application/xhtml+xml',
      'Accept-Language': 'en-US,en;q=0.9',
    },
    redirect: 'follow',
  })
  const html = await res.text()
  return { finalUrl: res.url || url, html }
}

/** Instagram media endpoint redirects to the actual image CDN URL. */
async function igMediaUrl(shortcode: string): Promise<string | null> {
  try {
    const res = await fetch(`https://www.instagram.com/p/${shortcode}/media/?size=l`, {
      headers: { 'User-Agent': UA, Accept: '*/*' },
      redirect: 'manual',
    })
    const loc = res.headers.get('location')
    if (loc && /^https?:\/\//i.test(loc) && /scontent|cdninstagram/i.test(loc)) return loc
    // some runtimes auto-follow; if body is binary-ish we still have res.url
    if (res.url && /scontent|cdninstagram/i.test(res.url) && res.url !== `https://www.instagram.com/p/${shortcode}/media/?size=l`) {
      return res.url
    }
  } catch {
    /* ignore */
  }
  return null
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
    let canonicalLink = parsed.link

    // --- Instagram oembed (caption + thumb when available) ---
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

    // --- Main page fetch (mobile UA + follow redirects) ---
    const { finalUrl, html } = await fetchHtml(parsed.link)
    canonicalLink = finalUrl.split('?')[0] || parsed.link

    // If Threads share redirected to /@user/post/, pick username
    if (platform === 'threads') {
      const mPost = finalUrl.match(/\/@([^/]+)\/post\/([A-Za-z0-9_-]+)/)
      if (mPost) {
        username = mPost[1]
        canonicalLink = `https://www.threads.net/@${mPost[1]}/post/${mPost[2]}`
      }
    }

    images = collectImages(html)
    playUrl = collectVideo(html) || undefined
    if (!caption) {
      caption =
        meta(html, 'og:description') ||
        meta(html, 'twitter:description') ||
        meta(html, 'og:title') ||
        ''
    }
    if (!thumb) thumb = meta(html, 'og:image')
    if (thumb && !images.includes(thumb)) images.unshift(thumb)

    // Username from og:title
    if (!parsed.username) {
      const title = meta(html, 'og:title') || ''
      const um = title.match(/@([\w.]+)/) || title.match(/^([\w.]+)\s/)
      if (um) username = um[1].replace(/^@/, '')
    }
    authorName = authorName || username

    // --- Instagram embed fallback (img tags on embed page) ---
    if (platform === 'instagram' && images.length === 0 && parsed.shortcode) {
      try {
        const { html: emb } = await fetchHtml(
          `https://www.instagram.com/p/${parsed.shortcode}/embed/`,
        )
        const embImgs = collectImages(emb)
        for (const u of embImgs) {
          if (!images.includes(u)) images.push(u)
        }
        if (!playUrl) playUrl = collectVideo(emb) || undefined
        if (!caption) {
          caption = meta(emb, 'og:description') || meta(emb, 'og:title') || caption
        }
      } catch {
        /* ignore */
      }
    }

    // --- Instagram /media/?size=l redirect = direct image URL ---
    if (platform === 'instagram' && images.length === 0 && parsed.shortcode) {
      const media = await igMediaUrl(parsed.shortcode)
      if (media) images.push(media)
    }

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
      link: canonicalLink,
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
