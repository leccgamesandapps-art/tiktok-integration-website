import type { VercelRequest, VercelResponse } from '@vercel/node'

const GUILD_ID = process.env.DISCORD_GUILD_ID || '1579496280995012728'
const CLIENT_ID = process.env.DISCORD_CLIENT_ID_BOT2 || '1581138822022959197'

const COMMANDS = [
  { name: 'xscc', description: 'Claim Xyrene Sopia Casia Calixterio fan role', type: 1 },
  {
    name: 'xyrenesopiacasiacalixterio',
    description: 'Claim Xyrene Sopia Casia Calixterio fan role',
    type: 1,
  },
  { name: 'fanstacker', description: 'List fan role claim commands', type: 1 },
  { name: 'help', description: 'Keepclip(Stacker) bot commands', type: 1 },
]

function authorized(req: VercelRequest): boolean {
  const auth = String(req.headers.authorization || '').trim()
  const bearer = auth.startsWith('Bearer ') ? auth.slice(7).trim() : ''
  const token = process.env.DISCORD_BOT_TOKEN_BOT2 || process.env.DISCORD_BOT_TOKEN || ''
  return bearer === 'keepclip-discord-reg-2026' || (!!token && bearer === token)
}

export default async function handler(req: VercelRequest, res: VercelResponse) {
  if (req.method === 'OPTIONS') return res.status(204).end()
  if (req.method !== 'POST') return res.status(405).json({ ok: false, error: 'POST only' })
  if (!authorized(req)) return res.status(401).json({ ok: false, error: 'Unauthorized' })

  const token = process.env.DISCORD_BOT_TOKEN_BOT2 || process.env.DISCORD_BOT_TOKEN
  if (!token) return res.status(503).json({ ok: false, error: 'Set DISCORD_BOT_TOKEN_BOT2 on Vercel' })

  const headers = {
    Authorization: `Bot ${token}`,
    'Content-Type': 'application/json',
  }

  try {
    await fetch(`https://discord.com/api/v10/applications/${CLIENT_ID}/commands`, {
      method: 'PUT',
      headers,
      body: JSON.stringify([]),
    })
    const guildRes = await fetch(
      `https://discord.com/api/v10/applications/${CLIENT_ID}/guilds/${GUILD_ID}/commands`,
      { method: 'PUT', headers, body: JSON.stringify(COMMANDS) },
    )
    const data = await guildRes.json()
    if (!guildRes.ok) return res.status(guildRes.status).json({ ok: false, error: data })
    return res.status(200).json({
      ok: true,
      scope: `guild:${GUILD_ID}`,
      commands: data,
      inviteUrl:
        `https://discord.com/api/oauth2/authorize?client_id=${CLIENT_ID}` +
        `&permissions=268435456&scope=bot%20applications.commands`,
    })
  } catch (err) {
    console.error('stacker register', err)
    return res.status(500).json({ ok: false, error: 'register failed' })
  }
}
