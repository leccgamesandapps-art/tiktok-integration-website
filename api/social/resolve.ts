import type { VercelRequest, VercelResponse } from '@vercel/node'

/**
 * Instagram + Threads resolver.
 * Option B: paid public resolvers first (full carousels), then public scrape fallback.
 * TikTok stays on /api/tiktok/resolve — untouched.
 *
 * Env (set on Vercel):
 *   SOCIALFETCH_API_KEY  — preferred (x-api-key)
 *   IGRAM_API_KEY        — secondary (Authorization: Bearer)
 */
export const config = { maxDuration: 60 }

const UA =
  'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Mobile/15E148 Safari/604.1'

type VideoOut = {
  videoId: string
  link: string
  caption: string
  username: string
  authorName: string
  publishedAt: string
  duration: number
  hue: number
  views: number
  mediaType: 'video' | 'library'
  platform: 'instagram' | 'threads'
  images: string[]
  playUrl?: string
  coverUrl?: string
  downloadUrl?: string
  source?: string
}

type ExtractOk = {
  ok: true
  extraction_status: 'ok' | 'partial'
  extraction_note?: string
  media_count: number
  video: VideoOut
}

type ExtractErr = {
  ok: false
  error: string
  code: string
}

type ExtractResult = ExtractOk | ExtractErr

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
  return /cdninstagram|scontent|fbcdn|cdn\.threads|socialfetch|igram/i.test(u)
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

function parseIgShortcode(urlParam: string): {
  ok: true
  shortcode: string
  link: string
  isReel: boolean
} | { ok: false; error: string } {
  let url: URL
  try {
    url = new URL(urlParam.startsWith('http') ? urlParam : `https://${urlParam}`)
  } catch {
    return { ok: false, error: 'Unsupported URL' }
  }
  const host = url.hostname.replace(/^www\./, '').toLowerCase()
  if (host !== 'instagram.com' && host !== 'instagr.am') {
    return { ok: false, error: 'Unsupported URL' }
  }
  const m = url.pathname.match(/\/(?:p|reel|reels|tv|share)\/([A-Za-z0-9_-]+)/)
  if (!m) return { ok: false, error: 'Unsupported URL' }
  const shortcode = m[1]
  const isReel = /\/reel/i.test(url.pathname)
  const kind = isReel ? 'reel' : url.pathname.includes('/tv') ? 'tv' : 'p'
  return {
    ok: true,
    shortcode,
    link: `https://www.instagram.com/${kind}/${shortcode}/`,
    isReel,
  }
}

/* ---------- Option B: Social Fetch ---------- */

async function resolveSocialFetch(shortcode: string, link: string): Promise<ExtractResult | null> {
  const key = process.env.SOCIALFETCH_API_KEY?.trim()
  if (!key) return null

  try {
    const res = await fetch(
      `https://api.socialfetch.dev/v2/instagram/media/${encodeURIComponent(shortcode)}?include=files`,
      {
        headers: {
          'x-api-key': key,
          Accept: 'application/json',
        },
      },
    )
    if (!res.ok) {
      console.warn('socialfetch status', res.status)
      return null
    }
    const body = (await res.json()) as {
      data?: {
        lookupStatus?: string
        media?: {
          id?: string
          shortcode?: string
          url?: string
          kind?: string
          mediaType?: string | null
          caption?: string | null
          createdAt?: string
          owner?: { handle?: string; displayName?: string }
          imageUrl?: string | null
          thumbnailUrl?: string | null
          videoUrl?: string | null
          durationSec?: number | null
          carousel?: Array<{
            imageUrl?: string | null
            videoUrl?: string | null
            thumbnailUrl?: string | null
            mediaType?: string | null
          }> | null
        } | null
        files?: Array<{ url?: string; type?: string }> | null
      }
    }

    if (body.data?.lookupStatus === 'not_found' || !body.data?.media) {
      return {
        ok: false,
        error: 'Media unavailable. Post not found, deleted, or private.',
        code: 'media_unavailable',
      }
    }

    const m = body.data.media
    const files = body.data.files || []
    const images: string[] = []
    let playUrl: string | undefined

    // Prefer CDN files from include=files (stable order)
    if (files.length) {
      for (const f of files) {
        if (!f.url) continue
        if (/video|mp4/i.test(f.type || '') || /\.mp4(\?|$)/i.test(f.url)) {
          if (!playUrl) playUrl = f.url
        } else {
          images.push(f.url)
        }
      }
    }

    // Carousel items from media.carousel
    if (Array.isArray(m.carousel) && m.carousel.length) {
      for (const item of m.carousel) {
        if (item.videoUrl) {
          if (!playUrl) playUrl = item.videoUrl
        } else if (item.imageUrl) {
          if (!images.includes(item.imageUrl)) images.push(item.imageUrl)
        } else if (item.thumbnailUrl) {
          if (!images.includes(item.thumbnailUrl)) images.push(item.thumbnailUrl)
        }
      }
    }

    if (!images.length && m.imageUrl) images.push(m.imageUrl)
    if (!playUrl && m.videoUrl) playUrl = m.videoUrl

    if (!images.length && !playUrl) return null

    const pureVideo =
      (m.mediaType === 'video' || m.kind === 'reel') && images.length === 0 && !!playUrl
    const username = m.owner?.handle || 'instagram'
    const authorName = m.owner?.displayName || username

    return {
      ok: true,
      extraction_status: 'ok',
      media_count: pureVideo ? 1 : Math.max(images.length, playUrl && images.length === 0 ? 1 : images.length),
      video: {
        videoId: m.shortcode || shortcode,
        link: m.url || link,
        caption: (m.caption || 'Instagram post').slice(0, 500),
        username,
        authorName,
        publishedAt: m.createdAt || new Date().toISOString(),
        duration: pureVideo ? Math.max(1, Math.round(m.durationSec || 1)) : 0,
        hue: 280,
        views: 0,
        mediaType: pureVideo ? 'video' : 'library',
        platform: 'instagram',
        images: pureVideo ? [] : images,
        playUrl: pureVideo ? playUrl : images.length ? undefined : playUrl,
        coverUrl: images[0] || m.thumbnailUrl || m.imageUrl || undefined,
        downloadUrl: pureVideo ? playUrl : undefined,
        source: 'socialfetch',
      },
    }
  } catch (err) {
    console.warn('socialfetch error', err)
    return null
  }
}

/* ---------- Option B: IGramAPI ---------- */

async function resolveIgram(link: string, shortcode: string, isReel: boolean): Promise<ExtractResult | null> {
  const key = process.env.IGRAM_API_KEY?.trim()
  if (!key) return null

  try {
    const res = await fetch(
      `https://api.igramapi.com/v1/media?url=${encodeURIComponent(link)}`,
      {
        headers: {
          Authorization: `Bearer ${key}`,
          Accept: 'application/json',
        },
      },
    )
    if (!res.ok) {
      console.warn('igramapi status', res.status)
      return null
    }
    const j = (await res.json()) as {
      shortcode?: string
      media_type?: string
      video_url?: string | null
      thumbnail?: string | null
      caption?: string | null
      author?: { username?: string; full_name?: string }
      slides?: Array<{ type?: string; url?: string; thumbnail?: string }>
      permalink?: string
      taken_at?: number
      duration?: number | null
    }

    const images: string[] = []
    let playUrl: string | undefined

    if (Array.isArray(j.slides) && j.slides.length) {
      for (const s of j.slides) {
        if (!s.url) continue
        if (s.type === 'video' || /\.mp4(\?|$)/i.test(s.url)) {
          if (!playUrl) playUrl = s.url
        } else {
          images.push(s.url)
        }
      }
    }
    if (!playUrl && j.video_url) playUrl = j.video_url
    if (!images.length && j.media_type === 'image' && j.thumbnail) images.push(j.thumbnail)

    if (!images.length && !playUrl) return null

    const pureVideo =
      (j.media_type === 'video' || isReel) && images.length === 0 && !!playUrl
    const username = j.author?.username || 'instagram'
    const authorName = j.author?.full_name || username

    return {
      ok: true,
      extraction_status: 'ok',
      media_count: pureVideo ? 1 : images.length || 1,
      video: {
        videoId: j.shortcode || shortcode,
        link: j.permalink || link,
        caption: (j.caption || 'Instagram post').slice(0, 500),
        username,
        authorName,
        publishedAt: j.taken_at
          ? new Date(j.taken_at * 1000).toISOString()
          : new Date().toISOString(),
        duration: pureVideo ? Math.max(1, Math.round(j.duration || 1)) : 0,
        hue: 280,
        views: 0,
        mediaType: pureVideo ? 'video' : 'library',
        platform: 'instagram',
        images: pureVideo ? [] : images,
        playUrl: pureVideo ? playUrl : images.length ? undefined : playUrl,
        coverUrl: images[0] || j.thumbnail || undefined,
        downloadUrl: pureVideo ? playUrl : undefined,
        source: 'igramapi',
      },
    }
  } catch (err) {
    console.warn('igramapi error', err)
    return null
  }
}

/* ---------- Public scrape fallback ---------- */

async function extractInstagramScrape(urlParam: string): Promise<ExtractResult> {
  const parsed = parseIgShortcode(urlParam)
  if (!parsed.ok) {
    return { ok: false, error: parsed.error, code: 'unsupported_url' }
  }
  const { shortcode, link, isReel } = parsed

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
    const t =
      meta(html, 'og:description') || meta(html, 'twitter:description') || meta(html, 'og:title') || ''
    const p = parseOembedTitle(t)
    caption = p.caption
    if (p.username && username === 'instagram') username = p.username
  }
  caption = decodeHtml(caption)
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
      ok: false,
      error:
        'Media unavailable. This Instagram post may be private, deleted, or blocked from public access.',
      code: 'media_unavailable',
    }
  }

  const pureVideo = !!playUrl && images.length === 0 && isReel
  const note =
    images.length > 0 && images.length < 5
      ? 'Partial public scrape (no paid resolver key or provider returned incomplete). Add SOCIALFETCH_API_KEY or IGRAM_API_KEY on Vercel for full carousels.'
      : undefined

  return {
    ok: true,
    extraction_status: note ? 'partial' : 'ok',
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
      mediaType: pureVideo ? 'video' : 'library',
      platform: 'instagram',
      images: pureVideo ? [] : images,
      playUrl: pureVideo ? playUrl : undefined,
      coverUrl: images[0] || thumb || undefined,
      downloadUrl: pureVideo ? playUrl : undefined,
      source: 'scrape',
    },
  }
}

async function extractInstagram(urlParam: string): Promise<ExtractResult> {
  const parsed = parseIgShortcode(urlParam)
  if (!parsed.ok) {
    return { ok: false, error: parsed.error, code: 'unsupported_url' }
  }

  // 1) Social Fetch
  const sf = await resolveSocialFetch(parsed.shortcode, parsed.link)
  if (sf) return sf

  // 2) IGramAPI
  const ig = await resolveIgram(parsed.link, parsed.shortcode, parsed.isReel)
  if (ig) return ig

  // 3) Public scrape fallback
  return extractInstagramScrape(urlParam)
}

async function extractThreads(urlParam: string): Promise<ExtractResult> {
  let url: URL
  try {
    url = new URL(urlParam.startsWith('http') ? urlParam : `https://${urlParam}`)
  } catch {
    return { ok: false, error: 'Unsupported URL', code: 'unsupported_url' }
  }
  const host = url.hostname.replace(/^www\./, '').toLowerCase()
  if (host !== 'threads.net' && host !== 'threads.com') {
    return { ok: false, error: 'Unsupported URL', code: 'unsupported_url' }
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
    else return { ok: false, error: 'Unsupported URL', code: 'unsupported_url' }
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
      ok: false,
      error:
        status === 404
          ? 'This Threads post was not found (deleted or invalid link).'
          : 'Media unavailable from Threads. Public scrape is limited; a paid Threads resolver is not configured yet.',
      code: 'media_unavailable',
    }
  }

  const videoId =
    shortcode || `th_${Buffer.from(link).toString('base64url').slice(0, 16)}`

  return {
    ok: true,
    extraction_status: 'ok',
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
      mediaType: 'library',
      platform: 'threads',
      images,
      playUrl: images.length ? undefined : playUrl,
      coverUrl: images[0] || undefined,
      downloadUrl: images.length ? undefined : playUrl,
      source: 'scrape',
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
      source: result.video.source,
      video: result.video,
    })
  } catch (err) {
    console.error('social resolve', err)
    return res.status(500).json({ ok: false, error: 'Extraction failed', code: 'extraction_failed' })
  }
}
