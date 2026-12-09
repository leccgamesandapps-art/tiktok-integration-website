import type { VercelRequest, VercelResponse } from '@vercel/node'

/**
 * Combined Discord API (one function):
 * POST ?action=create-code | claim | register
 * GET  ?action=status
 */
export default async function handler(req: VercelRequest, res: VercelResponse) {
  res.setHeader('Access-Control-Allow-Origin', '*')
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS')
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization')
  if (req.method === 'OPTIONS') return res.status(204).end()

  const action = String(req.query.action || '').toLowerCase()

  if (action === 'status' || (req.method === 'GET' && !action)) {
    return status(req, res)
  }
  if (action === 'create-code' || action === 'create') {
    return createCode(req, res)
  }
  if (action === 'claim') {
    return claim(req, res)
  }
  if (action === 'register' || action === 'register-commands') {
    return registerCommands(req, res)
  }
  return res.status(400).json({
    ok: false,
    error: 'action=create-code|claim|status|register required',
  })
}

function authorized(req: VercelRequest): boolean {
  const secret = process.env.DISCORD_BOT_API_SECRET || ''
  const botToken = process.env.DISCORD_BOT_TOKEN || ''
  const auth = String(req.headers.authorization || '').trim()
  const q = typeof req.query.secret === 'string' ? req.query.secret : ''
  const bearer = auth.startsWith('Bearer ') ? auth.slice(7).trim() : ''
  return (
    (!!secret && (bearer === secret || q === secret)) ||
    (!!botToken && bearer === botToken)
  )
}

async function registerCommands(req: VercelRequest, res: VercelResponse) {
  if (!authorized(req)) {
    return res.status(401).json({
      ok: false,
      error: 'Unauthorized',
      hint: 'Authorization: Bearer <DISCORD_BOT_API_SECRET or DISCORD_BOT_TOKEN>',
    })
  }

  const token = process.env.DISCORD_BOT_TOKEN
  const clientId = process.env.DISCORD_CLIENT_ID || process.env.DISCORD_APPLICATION_ID
  const guildId = process.env.DISCORD_GUILD_ID || '1579496280995012728'
  if (!token || !clientId) {
    return res.status(503).json({ ok: false, error: 'Set DISCORD_BOT_TOKEN and DISCORD_CLIENT_ID' })
  }

  const body = [
    {
      name: 'keepclip',
      description: 'Keepclip — link Discord and share saved clips',
      options: [
        { type: 1, name: 'connect', description: 'Get a pairing code to link your Keepclip account' },
        { type: 1, name: 'verify', description: 'Check if Discord is linked to Keepclip' },
        { type: 1, name: 'disconnect', description: 'Unlink this Discord from Keepclip' },
        {
          type: 1,
          name: 'share',
          description: 'Post a saved Keepclip item by YourCode (must be connected)',
          options: [
            {
              type: 3,
              name: 'username',
              description: 'Discord username in this server',
              required: true,
            },
            {
              type: 3,
              name: 'yourcode',
              description: 'YourCode from website Saved → Share',
              required: true,
            },
          ],
        },
        { type: 1, name: 'help', description: 'List Keepclip bot commands' },
      ],
    },
  ]

  const url = `https://discord.com/api/v10/applications/${clientId}/guilds/${guildId}/commands`
  try {
    const r = await fetch(url, {
      method: 'PUT',
      headers: {
        Authorization: `Bot ${token}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(body),
    })
    const data = await r.json()
    if (!r.ok) return res.status(r.status).json({ ok: false, error: data })
    return res.status(200).json({
      ok: true,
      registered: Array.isArray(data) ? data.length : 1,
      scope: `guild:${guildId}`,
      commands: data,
    })
  } catch (err) {
    console.error('discord register', err)
    return res.status(500).json({ ok: false, error: 'Register failed' })
  }
}

async function createCode(req: VercelRequest, res: VercelResponse) {
  if (req.method !== 'POST') return res.status(405).json({ ok: false, error: 'POST only' })
  if (!authorized(req)) return res.status(401).json({ ok: false, error: 'Unauthorized' })

  const body = typeof req.body === 'string' ? JSON.parse(req.body) : req.body || {}
  const discordUserId = String(body.discordUserId || '').trim()
  const discordUsername = String(body.discordUsername || '').trim()
  const guildId = String(body.guildId || '').trim()
  if (!discordUserId) return res.status(400).json({ ok: false, error: 'discordUserId required' })

  const token = process.env.CLOUD_READ_WRITE_TOKEN || process.env.BLOB_READ_WRITE_TOKEN
  if (!token) return res.status(503).json({ ok: false, error: 'Blob token not configured' })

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
    })
    await put(`discord/users/${discordUserId}.json`, JSON.stringify({ ...payload, lastCode: code }), {
      access: 'public',
      contentType: 'application/json',
      token,
      addRandomSuffix: false,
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

async function claim(req: VercelRequest, res: VercelResponse) {
  if (req.method !== 'POST') return res.status(405).json({ ok: false, error: 'POST only' })
  const body = typeof req.body === 'string' ? JSON.parse(req.body) : req.body || {}
  const code = String(body.code || '')
    .trim()
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, '')
  const keepclipUserId = String(body.keepclipUserId || '').trim()
  const keepclipEmail = body.keepclipEmail ? String(body.keepclipEmail) : null
  const keepclipDisplayName = body.keepclipDisplayName ? String(body.keepclipDisplayName) : null
  if (!code || code.length < 6) {
    return res.status(400).json({ ok: false, error: 'Enter the 8-character code from Discord.' })
  }
  if (!keepclipUserId) return res.status(400).json({ ok: false, error: 'Log in to Keepclip first.' })

  const token = process.env.CLOUD_READ_WRITE_TOKEN || process.env.BLOB_READ_WRITE_TOKEN
  if (!token) return res.status(503).json({ ok: false, error: 'Server storage not configured' })

  try {
    const { list, put } = await import('@vercel/blob')
    const listed = await list({ prefix: `discord/codes/${code}.json`, token })
    const blob = listed.blobs.find((b) => b.pathname.endsWith(`${code}.json`))
    if (!blob?.url) {
      return res.status(404).json({ ok: false, error: 'Code not found. Run /keepclip connect in Discord again.' })
    }
    const raw = await fetch(blob.url)
    if (!raw.ok) return res.status(404).json({ ok: false, error: 'Code not found or expired.' })
    const data = (await raw.json()) as {
      code: string
      discordUserId: string
      discordUsername?: string | null
      guildId?: string | null
      expiresAt: string
      claimed: boolean
      keepclipUserId?: string | null
    }
    if (data.claimed && data.keepclipUserId && data.keepclipUserId !== keepclipUserId) {
      return res.status(409).json({ ok: false, error: 'This code was already used by another Keepclip account.' })
    }
    if (new Date(data.expiresAt).getTime() < Date.now() && !data.claimed) {
      return res.status(410).json({ ok: false, error: 'Code expired (15 min). Run /keepclip connect again in Discord.' })
    }
    const linked = {
      ...data,
      claimed: true,
      claimedAt: new Date().toISOString(),
      keepclipUserId,
      keepclipEmail,
      keepclipDisplayName,
    }
    await put(`discord/codes/${code}.json`, JSON.stringify(linked), {
      access: 'public',
      contentType: 'application/json',
      token,
      addRandomSuffix: false,
    })
    await put(
      `discord/users/${data.discordUserId}.json`,
      JSON.stringify({
        discordUserId: data.discordUserId,
        discordUsername: data.discordUsername || null,
        keepclipUserId,
        keepclipEmail,
        keepclipDisplayName,
        linkedAt: linked.claimedAt,
        guildId: data.guildId || null,
      }),
      { access: 'public', contentType: 'application/json', token, addRandomSuffix: false },
    )
    await put(
      `discord/keepclip/${keepclipUserId}.json`,
      JSON.stringify({
        keepclipUserId,
        discordUserId: data.discordUserId,
        discordUsername: data.discordUsername || null,
        linkedAt: linked.claimedAt,
      }),
      { access: 'public', contentType: 'application/json', token, addRandomSuffix: false },
    )
    return res.status(200).json({
      ok: true,
      discordUserId: data.discordUserId,
      discordUsername: data.discordUsername || null,
      linkedAt: linked.claimedAt,
    })
  } catch (err) {
    console.error('discord claim', err)
    return res.status(500).json({ ok: false, error: 'Could not link Discord' })
  }
}

async function status(req: VercelRequest, res: VercelResponse) {
  const keepclipUserId = typeof req.query.keepclipUserId === 'string' ? req.query.keepclipUserId : ''
  const discordUserId = typeof req.query.discordUserId === 'string' ? req.query.discordUserId : ''
  if (!keepclipUserId && !discordUserId) {
    return res.status(400).json({ ok: false, error: 'keepclipUserId or discordUserId required' })
  }
  const token = process.env.CLOUD_READ_WRITE_TOKEN || process.env.BLOB_READ_WRITE_TOKEN
  if (!token) return res.status(200).json({ ok: true, linked: false })
  try {
    const { list } = await import('@vercel/blob')
    const prefix = keepclipUserId
      ? `discord/keepclip/${keepclipUserId}.json`
      : `discord/users/${discordUserId}.json`
    const listed = await list({ prefix, token })
    const blob = listed.blobs[0]
    if (!blob?.url) return res.status(200).json({ ok: true, linked: false })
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
