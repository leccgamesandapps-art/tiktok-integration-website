import type { VercelRequest, VercelResponse } from '@vercel/node'

/** Register /keepclip commands (guild-scoped for instant update). */
export default async function handler(req: VercelRequest, res: VercelResponse) {
  res.setHeader('Access-Control-Allow-Origin', '*')
  if (req.method === 'OPTIONS') return res.status(204).end()

  const secret = process.env.DISCORD_BOT_API_SECRET || ''
  const botToken = process.env.DISCORD_BOT_TOKEN || ''
  const auth = String(req.headers.authorization || '').trim()
  const q = typeof req.query.secret === 'string' ? req.query.secret : ''
  const bearer = auth.startsWith('Bearer ') ? auth.slice(7).trim() : ''

  const okAuth =
    (secret && (bearer === secret || q === secret)) ||
    (botToken && bearer === botToken)

  if (!okAuth) {
    return res.status(401).json({
      ok: false,
      error: 'Unauthorized',
      hint: 'Use Authorization: Bearer <DISCORD_BOT_API_SECRET or DISCORD_BOT_TOKEN>',
    })
  }

  const token = botToken
  const clientId = process.env.DISCORD_CLIENT_ID || process.env.DISCORD_APPLICATION_ID
  const guildId = process.env.DISCORD_GUILD_ID || '1579496280995012728'
  if (!token || !clientId) {
    return res.status(503).json({ ok: false, error: 'Set DISCORD_BOT_TOKEN and DISCORD_CLIENT_ID on Vercel' })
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
              description: 'Discord username in this server (who you are sharing for/to)',
              required: true,
            },
            {
              type: 3,
              name: 'yourcode',
              description: 'YourCode from website Saved → Share → Share to Discord',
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
    console.error('discord-register', err)
    return res.status(500).json({ ok: false, error: 'Register failed' })
  }
}
