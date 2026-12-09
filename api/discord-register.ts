import type { VercelRequest, VercelResponse } from '@vercel/node'

/**
 * Register /keepclip slash commands with Discord.
 * GET or POST with header: Authorization: Bearer <DISCORD_BOT_API_SECRET>
 * or query ?secret= for one-time setup from browser (prefer Bearer).
 *
 * Env:
 *   DISCORD_BOT_TOKEN
 *   DISCORD_CLIENT_ID  (application id)
 *   DISCORD_GUILD_ID   (optional — register guild commands instantly)
 *   DISCORD_BOT_API_SECRET
 */
export default async function handler(req: VercelRequest, res: VercelResponse) {
  res.setHeader('Access-Control-Allow-Origin', '*')
  if (req.method === 'OPTIONS') return res.status(204).end()

  const secret = process.env.DISCORD_BOT_API_SECRET || ''
  const auth = String(req.headers.authorization || '')
  const q = typeof req.query.secret === 'string' ? req.query.secret : ''
  if (!secret || (auth !== `Bearer ${secret}` && q !== secret)) {
    return res.status(401).json({ ok: false, error: 'Unauthorized' })
  }

  const token = process.env.DISCORD_BOT_TOKEN
  const clientId = process.env.DISCORD_CLIENT_ID || process.env.DISCORD_APPLICATION_ID
  const guildId = process.env.DISCORD_GUILD_ID || '1579496280995012728'
  if (!token || !clientId) {
    return res.status(503).json({
      ok: false,
      error: 'Set DISCORD_BOT_TOKEN and DISCORD_CLIENT_ID on Vercel',
    })
  }

  const body = [
    {
      name: 'keepclip',
      description: 'Keepclip — link your Discord to keepclip.vercel.app',
      options: [
        {
          type: 1,
          name: 'connect',
          description: 'Get a pairing code to link Keepclip (15 minutes)',
        },
        {
          type: 1,
          name: 'verify',
          description: 'Check if this Discord account is linked to Keepclip',
        },
        {
          type: 1,
          name: 'help',
          description: 'How Keepclip Discord linking works',
        },
      ],
    },
  ]

  // Guild commands appear immediately; global can take up to 1 hour
  const url = guildId
    ? `https://discord.com/api/v10/applications/${clientId}/guilds/${guildId}/commands`
    : `https://discord.com/api/v10/applications/${clientId}/commands`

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
    if (!r.ok) {
      return res.status(r.status).json({ ok: false, error: data, url })
    }
    return res.status(200).json({
      ok: true,
      registered: Array.isArray(data) ? data.length : 1,
      scope: guildId ? `guild:${guildId}` : 'global',
      commands: data,
      interactionsUrl: 'https://keepclip.vercel.app/api/interactions',
      invite:
        `https://discord.com/api/oauth2/authorize?client_id=${clientId}&permissions=8&scope=bot%20applications.commands&guild_id=${guildId}`,
    })
  } catch (err) {
    console.error('discord-register', err)
    return res.status(500).json({ ok: false, error: 'Register failed' })
  }
}
