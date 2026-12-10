import type { VercelRequest, VercelResponse } from '@vercel/node'

/**
 * Instagram + Threads resolver (one function under Hobby limit).
 * Always returns mediaType library (images, video, or both).
 */
export const config = { maxDuration: 60 }

const UA =
  'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Mobile/15E148 Safari/604.1'

function decodeHtml(s: string): string {
  return s
    .replace(/&/g, '&')
    .replace(/&#064;/g, '@')
    .replace(/"/g, '"')
    .replace(/&#x27;/g, "'")
    .replace(/&#39;/g, "'")
    .replace(/</g, '<')
    .replace(/>/g, '>')
    .replace(/&#x([0-9a-fA-F]+);/g, (_, h) => {
      try {
        return String.fromCodePoint(parseInt(h, 16))
      } catch {
        return ''
      }
    })
    .replace(/&#(\d+);/g, (_, n) => {
      try {
        return String.fromCodePoint(parseInt(n, 10))
      } catch {
        return ''
      }
    })
    .replace(/\\u0026/g, '&')
    .replace(/\\\//g, '/')
    .replace(/\\u002F/gi, '/')
}

function meta(html: string, prop: string): string | null {
  const re1 = new RegExp(
    '<meta[^>]+property=["\']' + prop + '["\'][^>]+content=["\']([^"\']+)["\']',
    'i',
  )
  const re2 = new RegExp(
    '<meta[^>]+content=["\']([^"\']+)["\'][^>]+property=["\']' + prop + '["\']',
    'i',
  )
  const m = html.match(re1) || html.match(re2)
  return m ? decodeHtml(m[1]) : null
}

function collectImages(html: string): string[] {
  const out: string[] = []
  const seen = new Set<string>()
  const push = (u: string | null | undefined) => {
    if (!u) return
    u = decodeHtml(u).replace(/&/g, '&')
    if (!/^https?:\/\//i.test(u)) return
    if (/s150x150|s240x240|s320x320|favicon|sprite|rsrc\.php|profile_pic|\/v\/t51\.2885-19\//i.test(u))
      return
    if (seen.has(u)) return
    seen.add(u)
    out.push(u)
  }

  // Carousel children first
  const sidecarRe =
    /"edge_sidecar_to_children"[\s\S]{0,20000}?"edges"\s*:\s*\[([\s\S]{0,40000}?)\]/g
  for (const block of html.matchAll(sidecarRe)) {
    const edges = block[1] || ''
    for (const m of edges.matchAll(/"display_url"\s*:\s*"(https:[^"\\]+(?:\\u0026[^"\\]*)*)"/g)) {
      push(m[1])
    }
  }

  // carousel_media (mobile / API-shaped)
  for (const m of html.matchAll(/"carousel_media"[\s\S]{0,60000}/g)) {
    const block = m[0]
    for (const u of block.matchAll(/"display_url"\s*:\s*"(https:[^"\\]+(?:\\u0026[^"\\]*)*)"/g)) {
      push(u[1])
    }
    for (const u of block.matchAll(/"url"\s*:\s*"(https:\/\/scontent[^"\\]+)/g)) {
      push(u[1])
    }
  }

  push(meta(html, 'og:image'))
  push(meta(html, 'og:image:secure_url'))
  push(meta(html, 'twitter:image'))

  for (const m of html.matchAll(/"display_url"\s*:\s*"(https:[^"\\]+(?:\\u0026[^"\\]*)*)"/g)) {
    push(m[1])
  }
  for (const m of html.matchAll(/"image_versions2"[\s\S]{0,1200}?"url"\s*:\s*"(https:[^"\\]+)/g)) {
    push(m[1])
  }
  for (const m of html.matchAll(/"src"\s*:\s*"(https:\/\/scontent[^"\\]+)/g)) {
    push(m[1])
  }
  for (const m of html.matchAll(/srcset=["']([^"']+)["']/gi)) {
    for (const part of m[1].split(',')) {
      const url = part.trim().split(/\s+/)[0]
      if (url && /scontent|cdninstagram/i.test(url)) push(url)
    }
  }
  for (const m of html.matchAll(/<img[^>]+src=["'](https:\/\/scontent[^"']+)["']/gi)) {
    push(m[1])
  }

  // Prefer larger variants: drop tiny when we have full
  const unique: string[] = []
  const baseSeen = new Set<string>()
  // Sort so full-size (no s240) come first
  const ranked = [...out].sort((a, b) => {
    const score = (u: string) =>
      /e35_tt6|e35_|s1080|p1080/i.test(u) ? 0 : /s640|s480/i.test(u) ? 1 : 2
    return score(a) - score(b)
  })
  for (const u of ranked) {
    // Base without size query noise — use ig_cache_key when present
    let base = u
    const ck = u.match(/ig_cache_key=([^&]+)/)
    if (ck) base = ck[1]
    else base = u.split('?')[0]
    if (baseSeen.has(base)) continue
    baseSeen.add(base)
    unique.push(u)
  }
  return unique.slice(0, 30)
}

function collectVideo(html: string): string | null {
  const v = meta(html, 'og:video') || meta(html, 'og:video:secure_url')
  if (v) return v
  const m = html.match(/"video_versions"[\s\S]{0,300}?"url"\s*:\s*"(https:[^"\\]+)/)
  if (m) return decodeHtml(m[1])
  const m2 = html.match(/"video_url"\s*:\s*"(https:[^"\\]+(?:\\u0026[^"\\]*)*)"/)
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

async function igMediaUrl(shortcode: string): Promise<string | null> {
  try {
    const res = await fetch(`https://www.instagram.com/p/${shortcode}/media/?size=l`, {
      headers: { 'User-Agent': UA, Accept: '*/*' },
      redirect: 'manual',
    })
    const loc = res.headers.get('location')
    if (loc && /^https?:\/\//i.test(loc) && /scontent|cdninstagram/i.test(loc)) return loc
    if (
      res.url &&
      /scontent|cdninstagram/i.test(res.url) &&
      res.url !== `https://www.instagram.com/p/${shortcode}/media/?size=l`
    ) {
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
          caption = decodeHtml(j.title || '')
          authorName = j.author_name || ''
          if (j.author_url) {
            const u = j.author_url.split('/').filter(Boolean).pop()
            if (u) username = u
          }
          // Caption often starts with real handle: "nieng_10 on November…"
          const fromCap = caption.match(/^([A-Za-z0-9._]+)\s+on\s+/)
          if (fromCap) username = fromCap[1]
          thumb = j.thumbnail_url || null
        }
      } catch {
        /* continue */
      }
    }

    const { finalUrl, html } = await fetchHtml(parsed.link)
    canonicalLink = finalUrl.split('?')[0] || parsed.link

    if (platform === 'threads') {
      const mPost = finalUrl.match(/\/@([^/]+)\/post\/([A-Za-z0-9_-]+)/)
      if (mPost) {
        username = mPost[1]
        canonicalLink = `https://www.threads.net/@${mPost[1]}/post/${mPost[2]}`
      }
    }

    images = collectImages(html)
    playUrl = collectVideo(html) || undefined

    if (platform === 'instagram' && parsed.shortcode) {
      try {
        const { html: emb } = await fetchHtml(`https://www.instagram.com/p/${parsed.shortcode}/embed/`)
        const embImages = collectImages(emb)
        for (const u of embImages) {
          if (!images.some((existing) => {
            const a = existing.match(/ig_cache_key=([^&]+)/)?.[1] || existing.split('?')[0]
            const b = u.match(/ig_cache_key=([^&]+)/)?.[1] || u.split('?')[0]
            return a === b
          })) {
            images.push(u)
          }
        }
        if (!playUrl) playUrl = collectVideo(emb) || undefined
        if (!caption) {
          caption = meta(emb, 'og:description') || meta(emb, 'og:title') || caption
        }
      } catch {
        /* ignore */
      }

      // Optional mirror for extra slides when Instagram shell is thin
      if (images.length < 2) {
        try {
          const { html: dd } = await fetchHtml(`https://www.ddinstagram.com/p/${parsed.shortcode}/`)
          const more = collectImages(dd)
          for (const u of more) {
            if (!images.some((e) => e.split('?')[0] === u.split('?')[0])) images.push(u)
          }
        } catch {
          /* ignore */
        }
      }
    }

    if (!caption) {
      caption =
        meta(html, 'og:description') ||
        meta(html, 'twitter:description') ||
        meta(html, 'og:title') ||
        ''
    }
    caption = decodeHtml(caption)
    if (!thumb) thumb = meta(html, 'og:image')
    if (thumb && !images.some((u) => u.split('?')[0] === thumb!.split('?')[0])) images.unshift(thumb)

    if (!parsed.username) {
      const fromCap = caption.match(/^([A-Za-z0-9._]+)\s+on\s+/)
      if (fromCap) username = fromCap[1]
      else {
        const title = meta(html, 'og:title') || ''
        const um = title.match(/@([\w.]+)/) || title.match(/^([\w.]+)\s/)
        if (um) username = um[1].replace(/^@/, '')
      }
    }
    authorName = authorName || username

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
