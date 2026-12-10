import type { ExtractResult, MediaItem } from './types'
import {
  MOBILE_UA,
  collectPostImages,
  collectVideoUrl,
  decodeHtml,
  fetchHtml,
  meta,
  cacheKey,
  isPostImageUrl,
} from './html'

export function parseInstagramUrl(raw: string): {
  ok: true
  shortcode: string
  link: string
  isReel: boolean
} | { ok: false; error: string } {
  const value = raw.trim()
  if (!value) return { ok: false, error: 'Paste an Instagram link first.' }
  let url: URL
  try {
    url = new URL(value.startsWith('http') ? value : `https://${value}`)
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

function buildMediaItems(images: string[], playUrl?: string): MediaItem[] {
  const items: MediaItem[] = []
  let pos = 0
  for (const u of images) {
    items.push({
      original_media_url: u,
      thumbnail_url: u,
      media_type: 'image',
      position: pos++,
      download_status: 'pending',
    })
  }
  if (playUrl) {
    items.push({
      original_media_url: playUrl,
      thumbnail_url: images[0],
      media_type: 'video',
      position: pos++,
      download_status: 'pending',
    })
  }
  return items
}

/**
 * InstagramExtractor — public posts only.
 * Limitation: public HTML/embed often exposes only a subset of carousel slides
 * (Instagram does not publish full sidecar without auth).
 */
export async function InstagramExtractor(rawUrl: string): Promise<ExtractResult> {
  const parsed = parseInstagramUrl(rawUrl)
  if (!parsed.ok) {
    return { ok: false, error: parsed.error, code: 'unsupported_url' }
  }

  try {
    let caption = ''
    let username = 'instagram'
    let authorName = ''
    let thumb: string | null = null
    let images: string[] = []
    let playUrl: string | undefined

    // oembed for caption + handle
    try {
      const oe = await fetch(
        `https://api.instagram.com/oembed/?url=${encodeURIComponent(parsed.link)}&omitscript=true`,
        { headers: { 'User-Agent': MOBILE_UA, Accept: 'application/json' } },
      )
      if (oe.ok) {
        const j = (await oe.json()) as {
          title?: string
          author_name?: string
          author_url?: string
          thumbnail_url?: string
        }
        const title = decodeHtml(j.title || '')
        // "nieng_10 on November 18, 2026: "caption"."
        const handleMatch = title.match(/^([A-Za-z0-9._]+)\s+on\s+/)
        if (handleMatch) username = handleMatch[1]
        const capMatch = title.match(/^[A-Za-z0-9._]+\s+on\s+[A-Za-z]+\s+\d+,\s+\d+:\s*["“]?(.*?)["”]?\.?\s*$/)
        caption = decodeHtml(capMatch?.[1] || title)
        authorName = j.author_name || username
        if (!handleMatch && j.author_url) {
          const u = j.author_url.split('/').filter(Boolean).pop()
          if (u) username = u
        }
        thumb = j.thumbnail_url || null
      }
    } catch {
      /* continue */
    }

    // Embed is cleaner than main page for carousel imgs
    try {
      const { html: emb } = await fetchHtml(
        `https://www.instagram.com/p/${parsed.shortcode}/embed/captioned/`,
      )
      images = collectPostImages(emb)
      playUrl = collectVideoUrl(emb) || undefined
      if (!caption) caption = meta(emb, 'og:description') || meta(emb, 'og:title') || ''
    } catch {
      /* ignore */
    }

    const { finalUrl, html } = await fetchHtml(parsed.link)
    const more = collectPostImages(html)
    for (const u of more) {
      if (!images.some((e) => cacheKey(e) === cacheKey(u))) images.push(u)
    }
    if (!playUrl) playUrl = collectVideoUrl(html) || undefined
    if (!caption) {
      caption =
        meta(html, 'og:description') || meta(html, 'twitter:description') || meta(html, 'og:title') || ''
    }
    caption = decodeHtml(caption)
    if (!thumb) thumb = meta(html, 'og:image')

    // Dedupe + filter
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

    if (images.length === 0 && !playUrl && parsed.shortcode) {
      try {
        const res = await fetch(`https://www.instagram.com/p/${parsed.shortcode}/media/?size=l`, {
          headers: { 'User-Agent': MOBILE_UA },
          redirect: 'manual',
        })
        const loc = res.headers.get('location')
        if (loc && isPostImageUrl(loc)) images.push(loc)
      } catch {
        /* ignore */
      }
    }

    if (images.length === 0 && !playUrl) {
      return {
        ok: false,
        error:
          'Media unavailable. This Instagram post may be private, deleted, or blocked from public access.',
        code: 'media_unavailable',
      }
    }

    // Classification: pure single video reel → video; else library
    const pureVideo = !!playUrl && images.length === 0 && parsed.isReel
    const media_type = pureVideo ? 'video' : 'library'
    const media_items = buildMediaItems(images, pureVideo ? playUrl : playUrl && images.length ? playUrl : pureVideo ? playUrl : undefined)
    // For library with only images, don't force playUrl into items unless it's a mixed post
    const items: MediaItem[] = pureVideo
      ? [
          {
            original_media_url: playUrl!,
            thumbnail_url: thumb || undefined,
            media_type: 'video',
            position: 0,
            download_status: 'pending',
          },
        ]
      : buildMediaItems(images, undefined)

    const note =
      images.length > 0 && images.length < 5
        ? 'Instagram public pages often expose only a subset of carousel slides without login. Saved all publicly accessible media.'
        : undefined

    return {
      ok: true,
      post: {
        platform: 'instagram',
        original_post_url: rawUrl,
        canonical_post_url: finalUrl.split('?')[0] || parsed.link,
        username,
        authorName: authorName || username,
        caption: (caption || 'Instagram post').slice(0, 500),
        published_at: new Date().toISOString(),
        media_type,
        media_count: items.length,
        media_items: items,
        extraction_status: note ? 'partial' : 'ok',
        extraction_note: note,
        videoId: parsed.shortcode,
        images: pureVideo ? [] : images,
        playUrl: pureVideo ? playUrl : undefined,
        coverUrl: images[0] || thumb || undefined,
        downloadUrl: pureVideo ? playUrl : undefined,
        duration: pureVideo ? 1 : 0,
        views: 0,
        hue: 280,
      },
    }
  } catch (err) {
    console.error('InstagramExtractor', err)
    return {
      ok: false,
      error: 'Extraction failed for this Instagram link.',
      code: 'extraction_failed',
    }
  }
}
