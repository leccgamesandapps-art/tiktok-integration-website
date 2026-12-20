import type { VercelRequest, VercelResponse } from '@vercel/node'

/**
 * Combined Discord API (one function):
 * POST ?action=create-code | claim | register
 * GET  ?action=status
 * register: ?bot=1|keepclip|2|stacker|both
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
  const secret = (process.env.DISCORD_BOT_API_SECRET || '').trim()
  const botToken = (process.env.DISCORD_BOT_TOKEN || '').trim()
  const botToken2 = (
    process.env.DISCORD_BOT_TOKEN_BOT2 ||
    process.env.DISCORD_BOT_TOKEN2 ||
    ''
  ).trim()
  const auth = String(req.headers.authorization || '').trim()
  const q = typeof req.query.secret === 'string' ? req.query.secret.trim() : ''
  const bearer = auth.startsWith('Bearer ') ? auth.slice(7).trim() : ''
  // Reject placeholder strings people paste from docs
  if (!bearer && !q) return false
  if (/YOUR_|PLACEHOLDER|example/i.test(bearer) || /YOUR_|PLACEHOLDER|example/i.test(q)) return false
  if (secret && (bearer === secret || q === secret)) return true
  if (botToken && bearer === botToken) return true
  if (botToken2 && bearer === botToken2) return true
  return false
}

const KEEPCLIP_COMMANDS = [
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
        description: 'Server 1 — post by YourCode (TikTok/IG/Threads cloud)',
        options: [
          { type: 3, name: 'yourcode', description: 'YourCode from dashboard Saved → Share', required: true },
          { type: 3, name: 'username', description: 'Optional Discord username; omit = everyone', required: false },
        ],
      },
      {
        type: 1,
        name: 'yt_share',
        description: 'Server 2 — post by Your2Code (YouTube / secret cloud)',
        options: [
          { type: 3, name: 'your2code', description: 'Your2Code from yt-dashboard', required: true },
          { type: 3, name: 'username', description: 'Optional Discord username; omit = everyone', required: false },
        ],
      },
      { type: 1, name: 'help', description: 'List Keepclip bot commands' },
    ],
  },
]

/** Stacker only — /fanselect type:xscc (replaces /xscc to avoid Discord /tts remap) */
const STACKER_COMMANDS = [
  {
    name: 'fanselect',
    description: 'Claim a fan role by type',
    options: [
      {
        type: 3,
        name: 'type',
        description: 'Fan type',
        required: true,
        choices: [{ name: 'xscc — Xyrene Sopia Casia Calixterio', value: 'xscc' }],
      },
    ],
  },
  { name: 'fanstacker', description: 'List fan role claim commands' },
  { name: 'help', description: 'List Keepclip(Stacker) commands' },
]

async function putGuildCommands(clientId: string, guildId: string, token: string, commands: unknown[]) {
  const headers = {
    Authorization: `Bot ${token}`,
    'Content-Type': 'application/json',
  }
  const globalUrl = `https://discord.com/api/v10/applications/${clientId}/commands`
  await fetch(globalUrl, { method: 'PUT', headers, body: JSON.stringify([]) })
  const guildUrl = `https://discord.com/api/v10/applications/${clientId}/guilds/${guildId}/commands`
  const guildRes = await fetch(guildUrl, {
    method: 'PUT',
    headers,
    body: JSON.stringify(commands),
  })
  const guildData = await guildRes.json()
  return { ok: guildRes.ok, status: guildRes.status, data: guildData }
}

async function registerCommands(req: VercelRequest, res: VercelResponse) {
  if (!authorized(req)) {
    return res.status(401).json({
      ok: false,
      error: 'Unauthorized',
      hint:
        'Do NOT paste the words YOUR_DISCORD_BOT_API_SECRET. Copy the REAL bot token from Discord Developer Portal → Bot → Reset/Copy Token, or the value of DISCORD_BOT_TOKEN / DISCORD_BOT_TOKEN2 in Vercel.',
    })
  }

  const guildId = process.env.DISCORD_GUILD_ID || '1579496280995012728'
  const which = String(req.query.bot || req.query.which || 'both').toLowerCase()

  const token1 = (process.env.DISCORD_BOT_TOKEN || '').trim()
  const client1 =
    process.env.DISCORD_CLIENT_ID || process.env.DISCORD_APPLICATION_ID || '1580239810570748028'
  const token2 = (process.env.DISCORD_BOT_TOKEN_BOT2 || process.env.DISCORD_BOT_TOKEN2 || '').trim()
  const client2 =
    process.env.DISCORD_CLIENT_ID_BOT2 || process.env.DISCORD_CLIENT_ID2 || '1581138822022959197'

  const results: Record<string, unknown> = {}

  try {
    if (which === '1' || which === 'keepclip' || which === 'both' || which === 'all') {
      if (!token1) {
        results.keepclip = { ok: false, error: 'DISCORD_BOT_TOKEN missing on Vercel' }
      } else {
        const r = await putGuildCommands(client1, guildId, token1, KEEPCLIP_COMMANDS)
        results.keepclip = {
          ok: r.ok,
          status: r.status,
          scope: `guild:${guildId}`,
          commands: r.ok && Array.isArray(r.data) ? r.data.map((c: { name: string }) => c.name) : r.data,
        }
      }
    }

    if (which === '2' || which === 'stacker' || which === 'both' || which === 'all') {
      if (!token2) {
        results.stacker = { ok: false, error: 'DISCORD_BOT_TOKEN2 / DISCORD_BOT_TOKEN_BOT2 missing on Vercel' }
      } else {
        const r = await putGuildCommands(client2, guildId, token2, STACKER_COMMANDS)
        results.stacker = {
          ok: r.ok,
          status: r.status,
          scope: `guild:${guildId}`,
          commands: r.ok && Array.isArray(r.data) ? r.data.map((c: { name: string }) => c.name) : r.data,
        }
      }
    }

    const allOk = Object.values(results).every((v) => (v as { ok?: boolean }).ok)
    return res.status(allOk ? 200 : 207).json({
      ok: allOk,
      registered: results,
      note: 'Stacker commands: /fanselect type:xscc · /fanstacker · /help (no /xscc)',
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
