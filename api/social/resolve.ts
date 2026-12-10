import type { VercelRequest, VercelResponse } from '@vercel/node'

/**
 * Instagram + Threads resolver (one Hobby function).
 * TikTok stays on /api/tiktok/resolve — untouched.
 */
export const config = { maxDuration: 60 }

const UA =
  'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Mobile/15E148 Safari/604.1'

function decodeHtml(s: string): string {
  if (!s) return ''
  let out = s
  out = out.split('&' + 'amp;').join('&')
  out = out.split('&' + 'quot;').join('"')
  out = out.split('&' + '#39;').join("'")
  out = out.split('&' + '#x27;').join("'")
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
  out = out.replace(/\\u0026/g, '&').replace(/\\\//g, '/')
  if (out.includes('&' + 'quot;')) out = out.split('&' + 'quot;').join('"')
  return out
}

/** Parse "user on Month DD, YYYY: caption" oembed titles. */
function parseOembedTitle(title: string): { username?: string; caption: string } {
  const t = decodeHtml(title).trim()
  const handleMatch = t.match(/^([A-Za-z0-9._]+)\s+on\s+/)
  const username = handleMatch?.[1]
  const capMatch = t.match(
    /^[A-Za-z0-9._]+\s+on\s+[A-Za-z]+\s+\d{1,2},\s+\d{4}:\s*["“]?([\s\S]*?)["”]?\.?\s*$/,
  )
  let caption = (capMatch?.[1] || t).trim()
  caption = caption.replace(/^["“]|["”]$/g, '').trim()
  return { username, caption }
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

function isPostImageUrl(u: string): boolean {
  if (!/^https?:\/\//i.test(u)) return false
  if (/s150x150|s240x240|s320x320|favicon|sprite|rsrc\.php|profile_pic/i.test(u)) return false
  if (/\/v\/t51\.\d+-19\//i.test(u) || /\/v\/t51\.2885-19\//i.test(u)) return false
  return /cdninstagram|scontent|fbcdn|cdn\.threads/i.test(u)
}

function cacheKey(u: string): string {
  const m = u.match(/ig_cache_key=([^&]+)/)
  return m ? m[1] : u.split('?')[0]
}

function collectImages(html: string): string[] {
  const candidates: string[] = []
  const push = (raw?: string | null) => {
    if (!raw) return
    const u = decodeHtml(raw).split('&' + 'amp;').join('&')
    if (!isPostImageUrl(u)) return
    candidates.push(u)
  }
  for (const block of html.matchAll(/"edge_sidecar_to_children"[\s\S]{0,50000}/g)) {
    for (const m of block[0].matchAll(/"display_url"\s*:\s*"(https:[^"\\]+(?:\\u0026[^"\\]*)*)"/g))
      push(m[1])
  }
  for (const block of html.matchAll(/"carousel_media"[\s\S]{0,80000}/g)) {
    for (const m of block[0].matchAll(/"display_url"\s*:\s*"(https:[^"\\]+(?:\\u0026[^"\\]*)*)"/g))
      push(m[1])
  }
  for (const m of html.matchAll(/<img[^>]+src=["'](https:\/\/scontent[^"']+)["']/gi)) {
    if (/\/v\/t51\.[\d.]+-15\//i.test(m[1])) push(m[1])
  }
  for (const m of html.matchAll(/"display_url"\s*:\s*"(https:[^"\\]+(?:\\u0026[^"\\]*)*)"/g))
    push(m[1])
  if (!candidates.length) {
    push(meta(html, 'og:image'))
    push(meta(html, 'og:image:secure_url'))
  }
  const ranked = [...candidates].sort((a, b) => {
    const score = (u: string) => (/e35_tt6|e35_|s1080/i.test(u) ? 0 : /s240|p240/i.test(u) ? 2 : 1)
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
  return m2 ? decodeHtml(m2[1]) : null
}

async function fetchHtml(url: string) {
  const res = await fetch(url, {
    headers: {
      'User-Agent': UA,
      Accept: 'text/html,application/xhtml+xml',
      'Accept-Language': 'en-US,en;q=0.9',
    },
    redirect: 'follow',
  })
  return { finalUrl: res.url || url, html: await res.text(), status: res.status }
}

async function extractInstagram(urlParam: string) {
  let url: URL
  try {
    url = new URL(urlParam.startsWith('http') ? urlParam : `https://${urlParam}`)
  } catch {
    return { ok: false as const, error: 'Unsupported URL', code: 'unsupported_url' }
  }
  const host = url.hostname.replace(/^www\./, '').toLowerCase()
  if (host !== 'instagram.com' && host !== 'instagr.am') {
    return { ok: false as const, error: 'Unsupported URL', code: 'unsupported_url' }
  }
  const m = url.pathname.match(/\/(?:p|reel|reels|tv|share)\/([A-Za-z0-9_-]+)/)
  if (!m) return { ok: false as const, error: 'Unsupported URL', code: 'unsupported_url' }
  const shortcode = m[1]
  const isReel = /\/reel/i.test(url.pathname)
  const kind = isReel ? 'reel' : url.pathname.includes('/tv') ? 'tv' : 'p'
  const link = `https://www.instagram.com/${kind}/${shortcode}/`

  let caption = ''
  let username = 'instagram'
  let authorName = ''
  let thumb: string | null = null
  let images: string[] = []
  let playUrl: string | undefined

  try {
    const oe = await fetch(
      `https://api.instagram.com/oembed/?url=${encodeURIComponent(link)}&omitscript=true`,
      { headers: { 'User-Agent': UA, Accept: 'application/json' } },
    )
    if (oe.ok) {
      const j = (await oe.json()) as {
        title?: string
        author_name?: string
        author_url?: string
        thumbnail_url?: string
      }
      const parsedTitle = parseOembedTitle(j.title || '')
      if (parsedTitle.username) username = parsedTitle.username
      caption = parsedTitle.caption
      authorName = j.author_name || username
      if (username === 'instagram' && j.author_url) {
        const u = j.author_url.split('/').filter(Boolean).pop()
        if (u) username = u
      }
      thumb = j.thumbnail_url || null
    }
  } catch {
    /* continue */
  }

  try {
    const { html: emb } = await fetchHtml(`https://www.instagram.com/p/${shortcode}/embed/captioned/`)
    images = collectImages(emb)
    playUrl = collectVideo(emb) || undefined
    if (!caption) {
      const t = meta(emb, 'og:description') || meta(emb, 'og:title') || ''
      const p = parseOembedTitle(t)
      caption = p.caption
      if (p.username && username === 'instagram') username = p.username
    }
  } catch {
    /* ignore */
  }

  const { finalUrl, html } = await fetchHtml(link)
  for (const u of collectImages(html)) {
    if (!images.some((e) => cacheKey(e) === cacheKey(u))) images.push(u)
  }
  if (!playUrl) playUrl = collectVideo(html) || undefined
  if (!caption) {
    const t = meta(html, 'og:description') || meta(html, 'twitter:description') || meta(html, 'og:title') || ''
    const p = parseOembedTitle(t)
    caption = p.caption
    if (p.username && username === 'instagram') username = p.username
  }
  caption = decodeHtml(caption)
  // final handle from caption if still default
  if (username === 'instagram') {
    const p = parseOembedTitle(caption)
    if (p.username) {
      username = p.username
      caption = p.caption
    }
  }
  if (!thumb) thumb = meta(html, 'og:image')

  {
    const seen = new Set<string>()
    images = images.filter((u) => {
      if (!isPostImageUrl(u)) return false
      const k = cacheKey(u)
      if (seen.has(k)) return false
      seen.add(k)
      return true
    })
  }

  if (!images.length && !playUrl) {
    try {
      const res = await fetch(`https://www.instagram.com/p/${shortcode}/media/?size=l`, {
        headers: { 'User-Agent': UA },
        redirect: 'manual',
      })
      const loc = res.headers.get('location')
      if (loc && isPostImageUrl(loc)) images.push(loc)
    } catch {
      /* ignore */
    }
  }

  if (!images.length && !playUrl) {
    return {
      ok: false as const,
      error: 'Media unavailable. This Instagram post may be private, deleted, or blocked from public access.',
      code: 'media_unavailable',
    }
  }

  const pureVideo = !!playUrl && images.length === 0 && isReel
  const note =
    images.length > 0 && images.length < 5
      ? 'Instagram public pages often expose only a subset of carousel slides without login. Saved all publicly accessible media.'
      : undefined

  return {
    ok: true as const,
    extraction_status: note ? ('partial' as const) : ('ok' as const),
    extraction_note: note,
    media_count: pureVideo ? 1 : images.length,
    video: {
      videoId: shortcode,
      link: finalUrl.split('?')[0] || link,
      caption: (caption || 'Instagram post').slice(0, 500),
      username,
      authorName: authorName || username,
      publishedAt: new Date().toISOString(),
      duration: pureVideo ? 1 : 0,
      hue: 280,
      views: 0,
      mediaType: pureVideo ? ('video' as const) : ('library' as const),
      platform: 'instagram' as const,
      images: pureVideo ? [] : images,
      playUrl: pureVideo ? playUrl : undefined,
      coverUrl: images[0] || thumb || undefined,
      downloadUrl: pureVideo ? playUrl : undefined,
    },
  }
}

async function extractThreads(urlParam: string) {
  let url: URL
  try {
    url = new URL(urlParam.startsWith('http') ? urlParam : `https://${urlParam}`)
  } catch {
    return { ok: false as const, error: 'Unsupported URL', code: 'unsupported_url' }
  }
  const host = url.hostname.replace(/^www\./, '').toLowerCase()
  if (host !== 'threads.net' && host !== 'threads.com') {
    return { ok: false as const, error: 'Unsupported URL', code: 'unsupported_url' }
  }

  let link = url.toString()
  let username: string | null = null
  let shortcode: string | null = null
  const mPost = url.pathname.match(/\/@([^/]+)\/post\/([A-Za-z0-9_-]+)/)
  if (mPost) {
    username = mPost[1]
    shortcode = mPost[2]
    link = `https://www.threads.net/@${mPost[1]}/post/${mPost[2]}`
  } else {
    const mT = url.pathname.match(/\/t\/([A-Za-z0-9_-]+)/)
    const mShare = url.pathname.match(/\/share\/([A-Za-z0-9_-]+)/)
    shortcode = (mT || mShare)?.[1] || null
    if (mT) link = `https://www.threads.net/t/${mT[1]}`
    else if (mShare) link = `https://www.threads.net/share/${mShare[1]}`
    else return { ok: false as const, error: 'Unsupported URL', code: 'unsupported_url' }
  }

  const { finalUrl, html, status } = await fetchHtml(link)
  const m2 = finalUrl.match(/\/@([^/]+)\/post\/([A-Za-z0-9_-]+)/)
  if (m2) {
    username = m2[1]
    shortcode = m2[2]
  }

  let images = collectImages(html)
  let playUrl = collectVideo(html) || undefined
  let caption =
    meta(html, 'og:description') || meta(html, 'twitter:description') || meta(html, 'og:title') || ''
  caption = decodeHtml(caption)

  if (!images.length && !playUrl && m2) {
    const { html: html2 } = await fetchHtml(`https://www.threads.net/@${m2[1]}/post/${m2[2]}`)
    images = collectImages(html2)
    playUrl = collectVideo(html2) || undefined
    if (!caption) caption = decodeHtml(meta(html2, 'og:description') || meta(html2, 'og:title') || '')
  }

  {
    const seen = new Set<string>()
    images = images.filter((u) => {
      if (!isPostImageUrl(u)) return false
      const k = cacheKey(u)
      if (seen.has(k)) return false
      seen.add(k)
      return true
    })
  }

  if (!images.length && !playUrl) {
    return {
      ok: false as const,
      error:
        status === 404
          ? 'This Threads post was not found (deleted or invalid link).'
          : 'Media unavailable from Threads. Public pages often hide media from anonymous requests. Try a public /@user/post/… link.',
      code: 'media_unavailable',
    }
  }

  const videoId =
    shortcode || `th_${Buffer.from(link).toString('base64url').slice(0, 16)}`

  return {
    ok: true as const,
    extraction_status: 'ok' as const,
    extraction_note: undefined as string | undefined,
    media_count: images.length || (playUrl ? 1 : 0),
    video: {
      videoId,
      link: finalUrl.split('?')[0] || link,
      caption: (caption || 'Threads post').slice(0, 500),
      username: username || 'threads',
      authorName: username || 'threads',
      publishedAt: new Date().toISOString(),
      duration: playUrl && !images.length ? 1 : 0,
      hue: 220,
      views: 0,
      mediaType: 'library' as const,
      platform: 'threads' as const,
      images,
      playUrl: images.length ? undefined : playUrl,
      coverUrl: images[0] || undefined,
      downloadUrl: images.length ? undefined : playUrl,
    },
  }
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
  if (!urlParam) {
    return res.status(400).json({ ok: false, error: 'Unsupported URL', code: 'unsupported_url' })
  }

  try {
    const result =
      platform === 'threads' ? await extractThreads(urlParam) : await extractInstagram(urlParam)

    if (!result.ok) {
      const status =
        result.code === 'unsupported_url'
          ? 400
          : result.code === 'media_unavailable'
            ? 422
            : 502
      return res.status(status).json({ ok: false, error: result.error, code: result.code })
    }

    return res.status(200).json({
      ok: true,
      extraction_status: result.extraction_status,
      extraction_note: result.extraction_note,
      media_count: result.media_count,
      video: result.video,
    })
  } catch (err) {
    console.error('social resolve', err)
    return res.status(500).json({ ok: false, error: 'Extraction failed', code: 'extraction_failed' })
  }
}
