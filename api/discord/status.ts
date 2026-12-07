import type { VercelRequest, VercelResponse } from '@vercel/node'

/**
 * Check link status.
 * Query: keepclipUserId=…  OR  discordUserId=…
 * Bot may use Authorization Bearer for discordUserId lookups.
 */
export default async function handler(req: VercelRequest, res: VercelResponse) {
  res.setHeader('Access-Control-Allow-Origin', '*')
  if (req.method === 'OPTIONS') return res.status(204).end()

  const keepclipUserId = typeof req.query.keepclipUserId === 'string' ? req.query.keepclipUserId : ''
  const discordUserId = typeof req.query.discordUserId === 'string' ? req.query.discordUserId : ''

  if (!keepclipUserId && !discordUserId) {
    return res.status(400).json({ ok: false, error: 'keepclipUserId or discordUserId required' })
  }

  const token = process.env.CLOUD_READ_WRITE_TOKEN || process.env.BLOB_READ_WRITE_TOKEN
  if (!token) {
    return res.status(200).json({ ok: true, linked: false })
  }

  try {
    const { list } = await import('@vercel/blob')
    const prefix = keepclipUserId
      ? `discord/keepclip/${keepclipUserId}.json`
      : `discord/users/${discordUserId}.json`
    const listed = await list({ prefix, token })
    const blob = listed.blobs[0]
    if (!blob?.url) {
      return res.status(200).json({ ok: true, linked: false })
    }
    const data = await (await fetch(blob.url)).json()
    const linked = !!(data.keepclipUserId && data.discordUserId)
    return res.status(200).json({
      ok: true,
      linked,
      discordUserId: data.discordUserId || null,
      discordUsername: data.discordUsername || null,
      keepclipUserId: data.keepclipUserId || null,
      linkedAt: data.linkedAt || null,
    })
  } catch (err) {
    console.error('discord status', err)
    return res.status(200).json({ ok: true, linked: false })
  }
}
