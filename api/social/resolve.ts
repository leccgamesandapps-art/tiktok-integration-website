import type { VercelRequest, VercelResponse } from '@vercel/node'
import { InstagramExtractor } from '../../lib/extract/instagram'
import { ThreadsExtractor } from '../../lib/extract/threads'

/**
 * Instagram + Threads resolver (Hobby: one function).
 * Delegates to platform extractors; returns existing video shape for the dashboard.
 */
export const config = { maxDuration: 60 }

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

  const result =
    platform === 'threads' ? await ThreadsExtractor(urlParam) : await InstagramExtractor(urlParam)

  if (!result.ok) {
    const status =
      result.code === 'unsupported_url'
        ? 400
        : result.code === 'media_unavailable' || result.code === 'private'
          ? 422
          : 502
    return res.status(status).json({
      ok: false,
      error: result.error,
      code: result.code,
    })
  }

  const p = result.post
  return res.status(200).json({
    ok: true,
    extraction_status: p.extraction_status,
    extraction_note: p.extraction_note,
    media_count: p.media_count,
    video: {
      videoId: p.videoId,
      link: p.canonical_post_url,
      caption: p.caption,
      username: p.username,
      authorName: p.authorName,
      publishedAt: p.published_at,
      duration: p.duration,
      hue: p.hue,
      views: p.views,
      mediaType: p.media_type,
      platform: p.platform,
      images: p.images,
      playUrl: p.playUrl,
      coverUrl: p.coverUrl,
      downloadUrl: p.downloadUrl,
      mediaItems: p.media_items,
    },
  })
}
