import type { ExtractResult, MediaItem } from './types'
import {
  collectPostImages,
  collectVideoUrl,
  decodeHtml,
  fetchHtml,
  meta,
  cacheKey,
  isPostImageUrl,
} from './html'

export function parseThreadsUrl(raw: string): {
  ok: true
  link: string
  username: string | null
  shortcode: string | null
} | { ok: false; error: string } {
  const value = raw.trim()
  if (!value) return { ok: false, error: 'Paste a Threads link first.' }
  let url: URL
  try {
    url = new URL(value.startsWith('http') ? value : `https://${value}`)
  } catch {
    return { ok: false, error: 'Unsupported URL' }
  }
  const host = url.hostname.replace(/^www\./, '').toLowerCase()
  if (host !== 'threads.net' && host !== 'threads.com') {
    return { ok: false, error: 'Unsupported URL' }
  }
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
  const mShare = url.pathname.match(/\/share\/([A-Za-z0-9_-]+)/)
  if (mShare) {
    return {
      ok: true,
      username: null,
      shortcode: mShare[1],
      link: `https://www.threads.net/share/${mShare[1]}`,
    }
  }
  return { ok: false, error: 'Unsupported URL' }
}

/**
 * ThreadsExtractor — public posts only.
 * Threads/Meta often serves empty shells to anonymous scrapers; report clearly when media is missing.
 */
export async function ThreadsExtractor(rawUrl: string): Promise<ExtractResult> {
  const parsed = parseThreadsUrl(rawUrl)
  if (!parsed.ok) {
    return { ok: false, error: parsed.error, code: 'unsupported_url' }
  }

  try {
    const { finalUrl, html, status } = await fetchHtml(parsed.link)

    let username = parsed.username || 'threads'
    let shortcode = parsed.shortcode
    const mPost = finalUrl.match(/\/@([^/]+)\/post\/([A-Za-z0-9_-]+)/)
    if (mPost) {
      username = mPost[1]
      shortcode = mPost[2]
    }

    let images = collectPostImages(html)
    let playUrl = collectVideoUrl(html) || undefined
    let caption =
      meta(html, 'og:description') ||
      meta(html, 'twitter:description') ||
      meta(html, 'og:title') ||
      ''
    caption = decodeHtml(caption)

    // Secondary fetch canonical post URL if we only had /share/ or /t/
    if (images.length === 0 && !playUrl && mPost) {
      const { html: html2 } = await fetchHtml(
        `https://www.threads.net/@${mPost[1]}/post/${mPost[2]}`,
      )
      images = collectPostImages(html2)
      playUrl = collectVideoUrl(html2) || undefined
      if (!caption) {
        caption =
          meta(html2, 'og:description') || meta(html2, 'og:title') || caption
        caption = decodeHtml(caption)
      }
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

    if (images.length === 0 && !playUrl) {
      if (status === 404) {
        return {
          ok: false,
          error: 'This Threads post was not found (deleted or invalid link).',
          code: 'media_unavailable',
        }
      }
      return {
        ok: false,
        error:
          'Media unavailable from Threads. Public pages often hide media from anonymous requests. Try a public post with a direct /@user/post/… link.',
        code: 'media_unavailable',
      }
    }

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
    if (playUrl && images.length === 0) {
      items.push({
        original_media_url: playUrl,
        media_type: 'video',
        position: pos++,
        download_status: 'pending',
      })
    }

    const videoId =
      shortcode || `th_${Buffer.from(parsed.link).toString('base64url').slice(0, 16)}`

    return {
      ok: true,
      post: {
        platform: 'threads',
        original_post_url: rawUrl,
        canonical_post_url: finalUrl.split('?')[0] || parsed.link,
        username,
        authorName: username,
        caption: (caption || 'Threads post').slice(0, 500),
        published_at: new Date().toISOString(),
        media_type: 'library',
        media_count: items.length,
        media_items: items,
        extraction_status: 'ok',
        videoId,
        images,
        playUrl: images.length === 0 ? playUrl : undefined,
        coverUrl: images[0] || undefined,
        downloadUrl: images.length === 0 ? playUrl : undefined,
        duration: playUrl && images.length === 0 ? 1 : 0,
        views: 0,
        hue: 220,
      },
    }
  } catch (err) {
    console.error('ThreadsExtractor', err)
    return {
      ok: false,
      error: 'Extraction failed for this Threads link.',
      code: 'extraction_failed',
    }
  }
}
