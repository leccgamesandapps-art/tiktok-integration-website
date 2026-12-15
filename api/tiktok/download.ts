import type { VercelRequest, VercelResponse } from '@vercel/node'

/**
 * Proxies media so the browser can play / download / archive it
 * (avoids cross-origin blocks on TikTok / Instagram / Threads CDNs).
 * Use ?inline=1 for <video>/<img> playback (no attachment header).
 */
export default async function handler(req: VercelRequest, res: VercelResponse) {
  const src = typeof req.query.src === 'string' ? req.query.src : ''
  const name = typeof req.query.name === 'string' ? req.query.name : 'keepclip-media.bin'
  const inline =
    req.query.inline === '1' ||
    req.query.inline === 'true' ||
    String(req.query.inline || '').toLowerCase() === 'yes'

  if (!src || !/^https?:\/\//i.test(src)) {
    return res.status(400).send('Missing src')
  }

  let referer = 'https://www.tiktok.com/'
  if (/cdninstagram|instagram\.com|fbcdn|scontent/i.test(src)) {
    referer = 'https://www.instagram.com/'
  } else if (/threads\.net|threads\.com|cdn\.threads/i.test(src)) {
    referer = 'https://www.threads.net/'
  }

  try {
    const upstream = await fetch(src, {
      headers: {
        'User-Agent':
          'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Mobile/15E148 Safari/604.1',
        Referer: referer,
        Accept: '*/*',
      },
    })

    if (!upstream.ok || !upstream.body) {
      return res.status(502).send('Upstream media fetch failed')
    }

    const contentType = upstream.headers.get('content-type') || 'application/octet-stream'
    const buf = Buffer.from(await upstream.arrayBuffer())

    res.setHeader('Content-Type', contentType)
    res.setHeader('Content-Length', String(buf.length))
    if (inline) {
      res.setHeader('Content-Disposition', `inline; filename="${name.replace(/[^\w.-]+/g, '_')}"`)
    } else {
      res.setHeader(
        'Content-Disposition',
        `attachment; filename="${name.replace(/[^\w.-]+/g, '_')}"`,
      )
    }
    res.setHeader('Cache-Control', 'private, max-age=3600')
    res.setHeader('Access-Control-Allow-Origin', '*')
    return res.status(200).send(buf)
  } catch (err) {
    console.error('download proxy error', err)
    return res.status(500).send('Download failed')
  }
}
