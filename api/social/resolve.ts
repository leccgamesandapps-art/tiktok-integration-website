import type { VercelRequest, VercelResponse } from '@vercel/node'

/** Instagram + Threads resolver. Always mediaType library. */
export const config = { maxDuration: 60 }

const UA =
  'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Mobile/15E148 Safari/604.1'

/** Decode entities without embedding & / " in source (tooling-safe). */
function decodeHtml(s: string): string {
  if (!s) return ''
  let out = s
  // order: amp last would break others — decode amp first via split
  out = out.split('&' + 'amp;').join('&')
  out = out.split('&' + 'quot;').join('"')
  out = out.split('&' + '#39;').join("'")
  out = out.split('&' + '#x27;').join("'")
  out = out.split('&' + 'lt;').join('<')
  out = out.split('&' + 'gt;').join('>')
  out = out.split('&' + '#064;').join('@')
  out = out.replace(/&#x([0-9a-fA-F]+);/gi, (_, h) => {
    try {
      return String.fromCodePoint(parseInt(h, 16))
    } catch {
      return ''
    }
  })
  out = out.replace(/&#(\d+);/g, (_, n) => {
    try {
      return String.fromCodePoint(parseInt(n, 10))
    } catch {
      return ''
    }
  })
  out = out.replace(/\\u0026/g, '&').replace(/\\\//g, '/').replace(/\\u002F/gi, '/')
  // second pass if double-encoded
  if (out.includes('&' + 'quot;') || out.includes('&' + 'amp;')) {
    out = out.split('&' + 'amp;').join('&')
    out = out.split('&' + 'quot;').join('"')
  }
  return out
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

/** Only real post media (t51.*-15), never profile (-19) or tiny thumbs. */
function isPostMediaUrl(u: string): boolean {
  if (!/^https?:\/\//i.test(u)) return false
  if (/s150x150|s240x240|s320x320|favicon|sprite|rsrc\.php|profile_pic/i.test(u)) return false
  // Instagram profile avatars
  if (/\/v\/t51\.\d+-19\//i.test(u)) return false
  if (/\/v\/t51\.2885-19\//i.test(u)) return false
  // Prefer known post media paths or generic scontent with e35 full size
  if (/cdninstagram|scontent/i.test(u)) return true
  return false
}

function cacheKey(u: string): string {
  const m = u.match(/ig_cache_key=([^&]+)/)
  if (m) return m[1]
  // strip size query for dedupe
  return u.split('?')[0]
}

function collectImages(html: string): string[] {
  const candidates: string[] = []
  const push = (raw: string | null | undefined) => {
    if (!raw) return
    let u = decodeHtml(raw).split('&' + 'amp;').join('&')
    if (!isPostMediaUrl(u)) return
    candidates.push(u)
  }

  // 1) sidecar / carousel JSON first (best)
  for (const block of html.matchAll(/"edge_sidecar_to_children"[\s\S]{0,50000}/g)) {
    for (const m of block[0].matchAll(/"display_url"\s*:\s*"(https:[^"\\]+(?:\\u0026[^"\\]*)*)"/g)) {
      push(m[1])
    }
  }
  for (const block of html.matchAll(/"carousel_media"[\s\S]{0,80000}/g)) {
    for (const m of block[0].matchAll(/"display_url"\s*:\s*"(https:[^"\\]+(?:\\u0026[^"\\]*)*)"/g)) {
      push(m[1])
    }
  }

  // 2) embed page <img> tags that are post media (-15)
  for (const m of html.matchAll(/<img[^>]+src=["'](https:\/\/scontent[^"']+)["']/gi)) {
    if (/\/v\/t51\.[\d.]+-15\//i.test(m[1])) push(m[1])
  }

  // 3) display_url anywhere, still filtered
  for (const m of html.matchAll(/"display_url"\s*:\s*"(https:[^"\\]+(?:\\u0026[^"\\]*)*)"/g)) {
    push(m[1])
  }

  // 4) og:image only if still empty
  if (candidates.length === 0) {
    push(meta(html, 'og:image'))
    push(meta(html, 'og:image:secure_url'))
  }

  // Rank full-size first, dedupe by cache key
  const ranked = [...candidates].sort((a, b) => {
    const score = (u: string) =>
      /e35_tt6|e35_(?!p)|s1080|p1080/i.test(u) ? 0 : /s640|s480|p240|s240/i.test(u) ? 2 : 1
    return score(a) - score(b)
  })
  const unique: string[] = []
  const seen = new Set<string>()
  for (const u of ranked) {
    const k = cacheKey(u)
    if (seen.has(k)) continue
    seen.add(k)
    unique.push(u)
  }
  return unique.slice(0, 20)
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

    // Prefer embed page for Instagram carousels (cleaner media list)
    if (platform === 'instagram' && parsed.shortcode) {
      try {
        const { html: emb } = await fetchHtml(
          `https://www.instagram.com/p/${parsed.shortcode}/embed/captioned/`,
        )
        images = collectImages(emb)
        if (!playUrl) playUrl = collectVideo(emb) || undefined
        if (!caption) caption = meta(emb, 'og:description') || meta(emb, 'og:title') || ''
      } catch {
        /* ignore */
      }
    }

    if (images.length === 0) {
      images = collectImages(html)
      playUrl = playUrl || collectVideo(html) || undefined
    } else {
      const more = collectImages(html)
      for (const u of more) {
        if (!images.some((e) => cacheKey(e) === cacheKey(u))) images.push(u)
      }
      if (!playUrl) playUrl = collectVideo(html) || undefined
    }

    if (!caption) {
      caption =
        meta(html, 'og:description') ||
        meta(html, 'twitter:description') ||
        meta(html, 'og:title') ||
        ''
    }
    caption = decodeHtml(caption)

    // Strip oembed noise: 'user on Date: "caption".' → keep readable caption
    const oembedNoise = caption.match(/^[A-Za-z0-9._]+\s+on\s+[A-Za-z]+\s+\d+,\s+\d+:\s*["“]?(.*?)["”]?\.?\s*$/)
    if (oembedNoise && oembedNoise[1]) {
      caption = oembedNoise[1].trim()
    }

    if (!thumb) thumb = meta(html, 'og:image')
    // Do NOT unshift random og:image if we already have carousel slides
    if (images.length === 0 && thumb && isPostMediaUrl(thumb)) images.push(thumb)

    if (!parsed.username) {
      const fromCap = (caption || '').match(/^([A-Za-z0-9._]+)\s+on\s+/)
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

    // Final filter + dedupe
    {
      const seen = new Set<string>()
      images = images.filter((u) => {
        if (!isPostMediaUrl(u)) return false
        const k = cacheKey(u)
        if (seen.has(k)) return false
        seen.add(k)
        return true
      })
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
      images: images.length ? images : playUrl ? [thumb || playUrl].filter(Boolean) : [],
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
