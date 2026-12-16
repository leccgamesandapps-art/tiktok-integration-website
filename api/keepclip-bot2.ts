import type { VercelRequest, VercelResponse } from '@vercel/node'
import { createPublicKey, verify } from 'node:crypto'

/**
 * Keepclip(Stacker) Bot 2 — fan roles / channel-gated commands
 * Interaction Endpoint URL:
 *   https://keepclip.vercel.app/api/keepclip-bot2
 *
 * Env (set on Vercel — never commit tokens):
 *   DISCORD_PUBLIC_KEY_BOT2
 *   DISCORD_BOT_TOKEN_BOT2
 *   DISCORD_GUILD_ID=1579496280995012728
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
  data?: {
    name?: string
  }
  member?: {
    user?: { id: string; username: string }
    roles?: string[]
  }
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

function verifySig(raw: string, signature: string | undefined, timestamp: string | undefined) {
  const pub =
    process.env.DISCORD_PUBLIC_KEY_BOT2 ||
    process.env.DISCORD_PUBLIC_KEY_STACKER ||
    process.env.DISCORD_PUBLIC_KEY ||
    ''
  if (!pub || !signature || !timestamp) return false
  try {
    const key = createPublicKey({
      key: Buffer.from('302a300506032b6570032100' + pub, 'hex'),
      format: 'der',
      type: 'spki',
    })
    return verify(null, Buffer.from(timestamp + raw), key, Buffer.from(signature, 'hex'))
  } catch {
    return false
  }
}

function ephemeral(content: string) {
  return { type: 4, data: { content, flags: 64 } }
}

function embedReply(title: string, description: string, color = 0x5865f2) {
  return {
    type: 4,
    data: {
      embeds: [{ title, description, color }],
    },
  }
}

async function rest(method: string, path: string, body?: unknown) {
  const token = process.env.DISCORD_BOT_TOKEN_BOT2 || process.env.DISCORD_BOT_TOKEN
  if (!token) throw new Error('DISCORD_BOT_TOKEN_BOT2 not set')
  const res = await fetch(`https://discord.com/api/v10${path}`, {
    method,
    headers: {
      Authorization: `Bot ${token}`,
      'Content-Type': 'application/json',
    },
    body: body ? JSON.stringify(body) : undefined,
  })
  if (!res.ok) {
    const t = await res.text()
    throw new Error(`${res.status} ${t}`)
  }
  if (res.status === 204) return null
  return res.json()
}

export default async function handler(req: VercelRequest, res: VercelResponse) {
  if (req.method !== 'POST') return res.status(405).send('POST only')

  const raw = await readRawBody(req)
  const signature = req.headers['x-signature-ed25519'] as string | undefined
  const timestamp = req.headers['x-signature-timestamp'] as string | undefined
  if (!verifySig(raw, signature, timestamp)) {
    return res.status(401).send('invalid request signature')
  }

  let interaction: Interaction
  try {
    interaction = JSON.parse(raw)
  } catch {
    return res.status(400).send('bad json')
  }

  if (interaction.type === 1) return res.status(200).json({ type: 1 })
  if (interaction.type !== 2) return res.status(200).json({ type: 1 })

  if (interaction.guild_id && interaction.guild_id !== GUILD_ID) {
    return res.status(200).json(ephemeral('This bot only works in the official Keepclip server.'))
  }

  const name = (interaction.data?.name || '').toLowerCase()
  const channelId = interaction.channel_id || ''
  const roles = interaction.member?.roles || []
  const userId = interaction.member?.user?.id || interaction.user?.id || ''

  const inChannel = channelId === CHANNEL_ID
  const hasRequired = roles.includes(ROLE_REQUIRED)

  if (['xyrenesopiacasiacalixterio', 'xscc'].includes(name)) {
    if (!inChannel) {
      return res.status(200).json(ephemeral(`Use this command in <#${CHANNEL_ID}> only.`))
    }
    if (!hasRequired) {
      return res.status(200).json(ephemeral('You needed to ask owner to give this role one to you'))
    }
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
        ephemeral(
          'Could not assign role. Check bot **Manage Roles** and that the bot role is above the fan role.',
        ),
      )
    }
  }

  if (name === 'fanstacker') {
    if (!inChannel) {
      return res.status(200).json(ephemeral(`Use this command in <#${CHANNEL_ID}> only.`))
    }
    if (!hasRequired) {
      return res.status(200).json(ephemeral('You needed to ask owner to give this role one to you'))
    }
    return res.status(200).json(
      embedReply(
        'Fan Role Commands',
        [
          'Claim fan roles here (channel-restricted):',
          '',
          '`/xscc` or `/xyrenesopiacasiacalixterio`',
          '→ Xyrene Sopia Casia Calixterio fan role',
          '',
          'More fan claims can be added later.',
        ].join('\n'),
        0x57f287,
      ),
    )
  }

  if (name === 'help' || name === 'stacker-help') {
    if (!inChannel) {
      return res.status(200).json(ephemeral(`Use this command in <#${CHANNEL_ID}> only.`))
    }
    if (!hasRequired) {
      return res.status(200).json(ephemeral('You needed to ask owner to give this role one to you'))
    }
    return res.status(200).json(
      embedReply(
        'Bot Commands — Keepclip(Stacker)',
        [
          '**General**',
          '`/help` — this list',
          '`/fanstacker` — fan role command list',
          '',
          '**Fan roles**',
          '`/xscc` — claim Xyrene Sopia Casia Calixterio',
          '',
          'All commands only work in the verification channel.',
        ].join('\n'),
        0x5865f2,
      ),
    )
  }

  return res.status(200).json(ephemeral('Unknown Stacker command. Try `/help`.'))
}
