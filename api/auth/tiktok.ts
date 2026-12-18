import type { VercelRequest, VercelResponse } from '@vercel/node'

/**
 * TikTok Login Kit entry — LOCKED in V1 A1.4.
 * Media save from TikTok links still uses /api/tiktok/resolve (unrelated to OAuth connect).
 */
export default function handler(req: VercelRequest, res: VercelResponse) {
  res.setHeader('Access-Control-Allow-Origin', '*')
  if (req.method === 'OPTIONS') return res.status(204).end()

  const accept = String(req.headers.accept || '')
  if (accept.includes('text/html') && !String(req.query.json || '')) {
    res.statusCode = 302
    res.setHeader(
      'Location',
      '/dashboard#settings?tiktok=locked&msg=' +
        encodeURIComponent('TikTok Connect is locked in V1 A1.4. Use Discord + link save instead.'),
    )
    return res.end()
  }

  return res.status(503).json({
    ok: false,
    locked: true,
    version: 'V1 A1.4',
    error: 'TikTok Connect is locked in V1 A1.4 due to connection issues. Saving TikTok/Instagram/Threads links still works from #link. Use Discord for account linking.',
  })
}
