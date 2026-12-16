import type { VercelRequest, VercelResponse } from '@vercel/node'
import { createPublicKey, verify } from 'node:crypto'

/**
 * Keepclip(Stacker) — Discord Interactions Endpoint
 * URL: https://keepclip.vercel.app/api/keepclip-bot2
 *
 * Vercel env (required for Discord Save / verification):
 *   DISCORD_PUBLIC_KEY_BOT2 = Public Key from Developer Portal
 *   DISCORD_BOT_TOKEN_BOT2  = Bot token
 *   DISCORD_GUILD_ID        = 1579496280995012728
 */

export const config = {
  api: { bodyParser: false },
  maxDuration: 30,
}

const GUILD_ID = process.env.DISCORD_GUILD_ID || '1579496280995012728'
const CHANNEL_ID = '1581137171732103199'
const ROLE_REQUIRED = '1581136104529207367'
const ROLE_FAN_XSCC = '1581136587104985098'

type Interaction = {
  type: number
  data?: { name?: string }
  member?: { user?: { id: string; username: string }; roles?: string[] }
  user?: { id: string; username: string }
  guild_id?: string
  channel_id?: string
}

function readRawBody(req: VercelRequest): Promise<string> {
  return new Promise((resolve, reject) => {
    const chunks: Buffer[] = []
    req.on('data', (chunk: Buffer | string) => {
      chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk))
    })
    req.on('end', () => resolve(Buffer.concat(chunks).toString('utf8')))
    req.on('error', reject)
  })
}

function verifyDiscordRequest(
  rawBody: string,
  signature: string,
  timestamp: string,
  publicKey: string,
): boolean {
  if (!signature || !timestamp || !publicKey) return false
  try {
    const key = createPublicKey({
      key: Buffer.concat([
        Buffer.from('302a300506032b6570032100', 'hex'),
        Buffer.from(publicKey.trim(), 'hex'),
      ]),
      format: 'der',
      type: 'spki',
    })
    return verify(null, Buffer.from(timestamp + rawBody), key, Buffer.from(signature, 'hex'))
  } catch (err) {
    console.error('stacker verify', err)
    return false
  }
}

function ephemeral(content: string) {
  return { type: 4, data: { flags: 64, content } }
}

function embedReply(title: string, description: string, color = 0x5865f2) {
  return { type: 4, data: { embeds: [{ title, description, color }] } }
}

async function rest(method: string, path: string, body?: unknown) {
  const token = process.env.DISCORD_BOT_TOKEN_BOT2 || process.env.DISCORD_BOT_TOKEN || ''
  if (!token) throw new Error('DISCORD_BOT_TOKEN_BOT2 not set')
  const res = await fetch(`https://discord.com/api/v10${path}`, {
    method,
    headers: {
      Authorization: `Bot ${token}`,
      'Content-Type': 'application/json',
    },
    body: body ? JSON.stringify(body) : undefined,
  })
  if (!res.ok) throw new Error(`${res.status} ${await res.text()}`)
  if (res.status === 204) return null
  return res.json()
}

export default async function handler(req: VercelRequest, res: VercelResponse) {
  if (req.method === 'GET') {
    const hasKey = !!(
      process.env.DISCORD_PUBLIC_KEY_BOT2 ||
      process.env.DISCORD_PUBLIC_KEY_STACKER ||
      process.env.DISCORD_PUBLIC_KEY
    )
    return res.status(200).json({
      ok: true,
      service: 'keepclip-stacker-bot2',
      publicKeyConfigured: hasKey,
      guildId: GUILD_ID,
      hint: 'Set Interactions Endpoint URL to this path in Discord Developer Portal',
    })
  }

  if (req.method !== 'POST') return res.status(405).send('POST only')

  let rawBody: string
  try {
    rawBody = await readRawBody(req)
  } catch {
    return res.status(400).send('bad body')
  }

  const publicKey = (
    process.env.DISCORD_PUBLIC_KEY_BOT2 ||
    process.env.DISCORD_PUBLIC_KEY_STACKER ||
    process.env.DISCORD_PUBLIC_KEY ||
    ''
  ).trim()

  const signature = String(req.headers['x-signature-ed25519'] || '')
  const timestamp = String(req.headers['x-signature-timestamp'] || '')

  if (!publicKey) {
    console.error('DISCORD_PUBLIC_KEY_BOT2 missing')
    return res.status(500).send('public key not configured')
  }

  if (!verifyDiscordRequest(rawBody, signature, timestamp, publicKey)) {
    console.error('invalid discord signature for stacker')
    return res.status(401).send('invalid request signature')
  }

  let interaction: Interaction
  try {
    interaction = JSON.parse(rawBody) as Interaction
  } catch {
    return res.status(400).send('bad json')
  }

  if (interaction.type === 1) {
    return res.status(200).json({ type: 1 })
  }

  if (interaction.type !== 2) {
    return res.status(200).json({ type: 1 })
  }

  if (interaction.guild_id && interaction.guild_id !== GUILD_ID) {
    return res.status(200).json(ephemeral('This bot only works in the official Keepclip server.'))
  }

  const name = (interaction.data?.name || '').toLowerCase()
  const channelId = interaction.channel_id || ''
  const roles = interaction.member?.roles || []
  const userId = interaction.member?.user?.id || interaction.user?.id || ''
  const inChannel = channelId === CHANNEL_ID
  const hasRequired = roles.includes(ROLE_REQUIRED)

  if (name === 'xscc' || name === 'xyrenesopiacasiacalixterio') {
    if (!inChannel) return res.status(200).json(ephemeral(`Use this command in <#${CHANNEL_ID}> only.`))
    if (!hasRequired)
      return res.status(200).json(ephemeral('You needed to ask owner to give this role one to you'))
    try {
      await rest('PUT', `/guilds/${GUILD_ID}/members/${userId}/roles/${ROLE_FAN_XSCC}`)
      return res.status(200).json(
        embedReply(
          'Role granted',
          'You have been given the **Xyrene Sopia Casia Calixterio** role!',
          0xeb459e,
        ),
      )
    } catch (e) {
      console.error('give role', e)
      return res.status(200).json(
        ephemeral('Could not assign role. Bot needs Manage Roles and must sit above the fan role.'),
      )
    }
  }

  if (name === 'fanstacker') {
    if (!inChannel) return res.status(200).json(ephemeral(`Use this command in <#${CHANNEL_ID}> only.`))
    if (!hasRequired)
      return res.status(200).json(ephemeral('You needed to ask owner to give this role one to you'))
    return res.status(200).json(
      embedReply(
        'Fan Role Commands',
        ['**/xscc** — claim Xyrene Sopia Casia Calixterio', '', 'More fan role commands can be added here.'].join(
          '\n',
        ),
        0x57f287,
      ),
    )
  }

  if (name === 'help' || name === 'stackerhelp') {
    if (!inChannel) return res.status(200).json(ephemeral(`Use this command in <#${CHANNEL_ID}> only.`))
    if (!hasRequired)
      return res.status(200).json(ephemeral('You needed to ask owner to give this role one to you'))
    return res.status(200).json(
      embedReply(
        'Bot Commands — Keepclip(Stacker)',
        [
          '**General**',
          '`/help` — this list',
          '`/fanstacker` — fan role list',
          '',
          '**Fan roles**',
          '`/xscc` — Xyrene Sopia Casia Calixterio',
          '',
          `Only in <#${CHANNEL_ID}>.`,
        ].join('\n'),
        0x5865f2,
      ),
    )
  }

  return res.status(200).json(ephemeral('Unknown command. Try `/help`.'))
}
