import type { VercelRequest, VercelResponse } from '@vercel/node'

/**
 * Discord bot creates a one-time pairing code for a Discord user.
 * Auth: Authorization: Bearer <DISCORD_BOT_API_SECRET>
 * Body: { discordUserId, discordUsername?, guildId? }
 */
export default async function handler(req: VercelRequest, res: VercelResponse) {
  res.setHeader('Access-Control-Allow-Origin', '*')
  res.setHeader('Access-Control-Allow-Methods', 'POST, OPTIONS')
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization')
  if (req.method === 'OPTIONS') return res.status(204).end()
  if (req.method !== 'POST') return res.status(405).json({ ok: false, error: 'POST only' })

  const secret = process.env.DISCORD_BOT_API_SECRET
  if (!secret) {
    return res.status(503).json({ ok: false, error: 'DISCORD_BOT_API_SECRET not configured on Vercel' })
  }

  const auth = String(req.headers.authorization || '')
  if (auth !== `Bearer ${secret}`) {
    return res.status(401).json({ ok: false, error: 'Unauthorized' })
  }

  const body = typeof req.body === 'string' ? JSON.parse(req.body) : req.body || {}
  const discordUserId = String(body.discordUserId || '').trim()
  const discordUsername = String(body.discordUsername || '').trim()
  const guildId = String(body.guildId || '').trim()

  if (!discordUserId) {
    return res.status(400).json({ ok: false, error: 'discordUserId required' })
  }

  const token = process.env.CLOUD_READ_WRITE_TOKEN || process.env.BLOB_READ_WRITE_TOKEN
  if (!token) {
    return res.status(503).json({ ok: false, error: 'Blob token not configured' })
  }

  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'
  let code = ''
  const arr = new Uint8Array(8)
  crypto.getRandomValues(arr)
  for (let i = 0; i < 8; i++) code += chars[arr[i] % chars.length]

  const expiresAt = new Date(Date.now() + 15 * 60 * 1000).toISOString()
  const payload = {
    code,
    discordUserId,
    discordUsername: discordUsername || null,
    guildId: guildId || null,
    createdAt: new Date().toISOString(),
    expiresAt,
    claimed: false,
    keepclipUserId: null as string | null,
  }

  try {
    const { put } = await import('@vercel/blob')
    await put(`discord/codes/${code}.json`, JSON.stringify(payload), {
      access: 'public',
      contentType: 'application/json',
      token,
      addRandomSuffix: false,
      allowOverwrite: true,
    })
    // index by discord user for /verify
    await put(`discord/users/${discordUserId}.json`, JSON.stringify({ ...payload, lastCode: code }), {
      access: 'public',
      contentType: 'application/json',
      token,
      addRandomSuffix: false,
      allowOverwrite: true,
    })

    return res.status(200).json({
      ok: true,
      code,
      expiresAt,
      expiresInSeconds: 15 * 60,
      claimUrl: 'https://keepclip.vercel.app/discord#connect',
      inviteUrl: 'https://discord.gg/z5Xa3AqWeY',
    })
  } catch (err) {
    console.error('discord create-code', err)
    return res.status(500).json({ ok: false, error: 'Could not create code' })
  }
}
