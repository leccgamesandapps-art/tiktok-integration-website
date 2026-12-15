import type { VercelRequest, VercelResponse } from '@vercel/node'
export const config = { maxDuration: 60 }
const UA =
  'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Mobile/15E148 Safari/604.1'

function decodeHtml(s: string): string {
  if (!s) return ''
  let o = s
  for (let i = 0; i < 4; i++) {
    const n = o
      .replace(/\\u0026/gi, '&')
      .replace(/\\u003d/gi, '=')
      .replace(/\\u0025/gi, '%')
      .replace(/\\\//g, '/')
      .replace(/\\"/g, '"')
    if (n === o) break
    o = n
  }
  o = o.split('&' + 'amp;').join('&').split('&' + 'quot;').join('"')
  o = o.replace(/&#x([0-9a-fA-F]+);/gi, (_, h) => {
    try {
      return String.fromCodePoint(parseInt(h, 16))
    } catch {
      return ''
    }
  })
  o = o.replace(/&#(\d+);/g, (_, n) => {
    try {
      return String.fromCodePoint(parseInt(n, 10))
    } catch {
      return ''
    }
  })
  return o
}

function meta(html: string, prop: string): string | null {
  const a = new RegExp(
    '<meta[^>]+property=["\']' + prop + '["\'][^>]+content=["\']([^"\']+)["\']',
    'i',
  )
  const b = new RegExp(
    '<meta[^>]+content=["\']([^"\']+)["\'][^>]+property=["\']' + prop + '["\']',
    'i',
  )
  const m = html.match(a) || html.match(b)
  return m ? decodeHtml(m[1]) : null
}

async function resolveInstagramUrl(urlParam: string) {
  let url: URL
  try {
    url = new URL(urlParam.startsWith('http') ? urlParam : `https://${urlParam}`)
  } catch {
    return { ok: false as const, error: 'Unsupported URL' }
  }
  const host = url.hostname.replace(/^www\./, '').toLowerCase()
  if (host !== 'instagram.com' && host !== 'instagr.am') {
    return { ok: false as const, error: 'Unsupported URL' }
  }
  if (/\/share\//i.test(url.pathname)) {
    try {
      const res = await fetch(url.toString(), {
        method: 'GET',
        headers: { 'User-Agent': UA, Accept: 'text/html' },
        redirect: 'manual',
      })
      const loc = res.headers.get('location') || res.headers.get('Location')
      if (loc) url = new URL(loc, 'https://www.instagram.com')
      else {
        const res2 = await fetch(url.toString(), {
          headers: { 'User-Agent': UA },
          redirect: 'follow',
        })
        url = new URL(res2.url)
        if (/\/share\//i.test(url.pathname)) {
          const html = await res2.text()
          const m = html.match(/instagram\.com\/(p|reel|reels|tv)\/([A-Za-z0-9_-]+)/)
          if (m) {
            const isReel = m[1].startsWith('reel')
            return {
              ok: true as const,
              shortcode: m[2],
              link: `https://www.instagram.com/${isReel ? 'reel' : m[1]}/${m[2]}/`,
              isReel,
            }
          }
        }
      }
    } catch {
      return {
        ok: false as const,
        error: 'Could not resolve Instagram share link. Copy the /p/ or /reel/ URL instead.',
      }
    }
  }
  const m = url.pathname.match(/\/(?:p|reel|reels|tv)\/([A-Za-z0-9_-]+)/)
  if (!m) return { ok: false as const, error: 'Unsupported URL' }
  const shortcode = m[1]
  const isReel = /\/reels?\//i.test(url.pathname)
  const kind = isReel ? 'reel' : url.pathname.includes('/tv') ? 'tv' : 'p'
  return {
    ok: true as const,
    shortcode,
    link: `https://www.instagram.com/${kind}/${shortcode}/`,
    isReel,
  }
}

function collectVideo(html: string): string | null {
  const v = meta(html, 'og:video') || meta(html, 'og:video:secure_url')
  if (v && /\.mp4/i.test(v)) return decodeHtml(v)

  const unescapeUrl = (raw: string) => {
    let u = raw
    for (let i = 0; i < 6; i++) {
      const n = u.replace(/\\u0026/gi, '&').replace(/\\\//g, '/')
      if (n === u) break
      u = n
    }
    return u
  }

  const m =
    html.match(/video_url\\":\\"(https:.*?\.mp4[^"]*)\\"/i) ||
    html.match(/"video_url"\s*:\s*"(https:[^"\\]+(?:\\u0026[^"\\]*)*\.mp4[^"]*)"/i) ||
    html.match(/"(https:\\\/\\\/scontent[^"]+\.mp4[^"]*)"/i)
  if (m?.[1]) {
    const url = unescapeUrl(m[1])
    if (/^https?:\/\//i.test(url) && /\.mp4/i.test(url)) return url
  }
  return null
}

function collectImages(html: string): string[] {
  const out: string[] = []
  const seen = new Set<string>()
  const push = (raw?: string | null) => {
    if (!raw) return
    let u = decodeHtml(raw).split('&' + 'amp;').join('&')
    u = u.replace(/\\\//g, '/')
    if (!/^https?:\/\//i.test(u)) return
    if (/s150x150|s240x240|s320x320|profile_pic|rsrc\.php|\/t51\.2885-|\/t51\.82787-19\//i.test(u))
      return
    if (!/cdninstagram|scontent|fbcdn/i.test(u)) return
    if (/\.mp4(\?|$)/i.test(u)) return
    const k = u.split('?')[0]
    if (seen.has(k)) return
    seen.add(k)
    out.push(u)
  }

  for (const m of html.matchAll(/"display_url"\s*:\s*"(https:[^"\\]+(?:\\u0026[^"\\]*)*)"/g)) {
    push(m[1])
  }
  for (const m of html.matchAll(/display_url\\*":\\*"(https:[^"\\]+)"/g)) {
    push(m[1])
  }
  for (const m of html.matchAll(/"image_versions2"[^]*?"url"\s*:\s*"(https:[^"\\]+)"/g)) {
    push(m[1])
  }
  const flat = html.replace(/\\\//g, '/').replace(/\\u0026/gi, '&')
  for (const m of flat.matchAll(/https:\/\/scontent[^"'\s\\]+\.(?:jpg|jpeg|webp|png)[^"'\s\\]*/gi)) {
    push(m[0])
  }
  push(meta(html, 'og:image'))
  return out.slice(0, 20)
}

async function fetchEmbed(shortcode: string, isReel: boolean) {
  const kinds = isReel ? ['reel', 'p'] : ['p', 'reel']
  const paths: string[] = []
  for (const kind of kinds) {
    paths.push(
      `https://www.instagram.com/${kind}/${shortcode}/embed/captioned/`,
      `https://www.instagram.com/${kind}/${shortcode}/embed/`,
    )
  }
  let best = { html: '', playUrl: null as string | null, images: [] as string[] }
  for (const path of paths) {
    try {
      const res = await fetch(path, {
        headers: {
          'User-Agent': UA,
          Accept: 'text/html,application/xhtml+xml',
          'Accept-Language': 'en-US,en;q=0.9',
        },
        redirect: 'follow',
      })
      if (!res.ok) continue
      const html = await res.text()
      if (html.length < 500) continue
      const playUrl = collectVideo(html)
      const images = collectImages(html)
      if (playUrl && !best.playUrl) best = { html, playUrl, images: images.length ? images : best.images }
      else if (images.length > best.images.length)
        best = { html, playUrl: best.playUrl || playUrl, images }
      else if (!best.html) best = { html, playUrl, images }
      if (best.playUrl && best.images.length) break
    } catch {
      /* next */
    }
  }
  return best
}

async function extractInstagram(urlParam: string) {
  const parsed = await resolveInstagramUrl(urlParam)
  if (!parsed.ok) return { ok: false as const, error: parsed.error, code: 'unsupported_url' }
  const { shortcode, link, isReel } = parsed
  let caption = ''
  let username = 'instagram'
  let author = 'instagram'
  let thumb: string | undefined

  try {
    const oe = await fetch(
      `https://api.instagram.com/oembed/?url=${encodeURIComponent(link)}&omitscript=true`,
      { headers: { 'User-Agent': UA } },
    )
    if (oe.ok) {
      const j = (await oe.json()) as {
        title?: string
        author_name?: string
        thumbnail_url?: string
        author_url?: string
      }
      caption = decodeHtml(j.title || '')
      if (j.author_name) author = j.author_name
      if (j.author_url) {
        const u = j.author_url.split('/').filter(Boolean).pop()
        if (u) username = u
      }
      const hm = caption.match(/^([A-Za-z0-9._]+)\s+on\s+/)
      if (hm) {
        username = hm[1]
        caption = caption
          .replace(/^[A-Za-z0-9._]+\s+on\s+[A-Za-z]+\s+\d{1,2},\s+\d{4}:\s*/i, '')
          .replace(/^["“]|["”]$/g, '')
      }
      thumb = j.thumbnail_url
    }
  } catch {
    /* continue */
  }

  const { playUrl, images: imgs } = await fetchEmbed(shortcode, isReel)
  let images = imgs.filter((u) => u && u !== thumb)
  if (thumb && !images.length) images = [thumb]
  if (!thumb && images[0]) thumb = images[0]

  if (!images.length && !playUrl && !thumb) {
    return {
      ok: false as const,
      error:
        'Media unavailable. This Instagram post may be private, deleted, or blocked from public access.',
      code: 'media_unavailable',
    }
  }

  const pureVideo = !!playUrl && (isReel || images.length === 0)
  const mediaType = pureVideo ? ('video' as const) : ('library' as const)
  const cover = images[0] || thumb

  return {
    ok: true as const,
    extraction_status: 'ok' as const,
    media_count: pureVideo ? 1 : Math.max(images.length || (thumb ? 1 : 0), playUrl ? 1 : 0, 1),
    video: {
      videoId: shortcode,
      link,
      caption: (caption || 'Instagram post').slice(0, 500),
      username,
      authorName: author || username,
      publishedAt: new Date().toISOString(),
      duration: pureVideo || playUrl ? 1 : 0,
      hue: 280,
      views: 0,
      mediaType,
      platform: 'instagram' as const,
      images: pureVideo ? [] : images.length ? images : thumb ? [thumb] : [],
      playUrl: playUrl || undefined,
      coverUrl: cover || thumb,
      downloadUrl: playUrl || undefined,
      source: 'scrape',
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
  const res = await fetch(url.toString(), {
    headers: { 'User-Agent': UA, Accept: 'text/html' },
    redirect: 'follow',
  })
  const html = await res.text()
  const images = collectImages(html)
  const playUrl = collectVideo(html) || undefined
  const thumb = meta(html, 'og:image') || undefined
  const caption = decodeHtml(meta(html, 'og:description') || meta(html, 'og:title') || 'Threads post')
  if (!images.length && !playUrl && !thumb) {
    return {
      ok: false as const,
      error: 'Media unavailable on Threads (private or blocked).',
      code: 'media_unavailable',
    }
  }
  const id = url.pathname.split('/').filter(Boolean).pop() || 'threads'
  const pureVideo = !!playUrl && images.length === 0
  const cover = images[0] || thumb
  return {
    ok: true as const,
    extraction_status: 'ok' as const,
    media_count: pureVideo ? 1 : Math.max(images.length || (thumb ? 1 : 0), 1),
    video: {
      videoId: id,
      link: url.toString().split('?')[0],
      caption: caption.slice(0, 500),
      username: 'threads',
      authorName: 'threads',
      publishedAt: new Date().toISOString(),
      duration: pureVideo || playUrl ? 1 : 0,
      hue: 260,
      views: 0,
      mediaType: pureVideo ? ('video' as const) : ('library' as const),
      platform: 'threads' as const,
      images: pureVideo ? [] : images.length ? images : thumb ? [thumb] : [],
      playUrl: playUrl || undefined,
      coverUrl: cover,
      downloadUrl: playUrl || undefined,
      source: 'scrape',
    },
  }
}

export default async function handler(req: VercelRequest, res: VercelResponse) {
  res.setHeader('Access-Control-Allow-Origin', '*')
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS')
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type')
  if (req.method === 'OPTIONS') return res.status(204).end()

  const body = typeof req.body === 'string' ? JSON.parse(req.body || '{}') : req.body || {}
  const urlParam =
    (typeof req.query.url === 'string' && req.query.url) ||
    (typeof body.url === 'string' && body.url) ||
    ''
  if (!urlParam) return res.status(400).json({ ok: false, error: 'url required', code: 'missing_url' })

  try {
    const lower = urlParam.toLowerCase()
    const result =
      lower.includes('threads.net') || lower.includes('threads.com')
        ? await extractThreads(urlParam)
        : await extractInstagram(urlParam)
    if (!result.ok) return res.status(200).json(result)
    return res.status(200).json({
      ok: true,
      extraction_status: result.extraction_status,
      media_count: result.media_count,
      video: result.video,
    })
  } catch (err) {
    console.error('social resolve', err)
    return res.status(500).json({ ok: false, error: 'Extraction failed', code: 'extraction_failed' })
  }
}
