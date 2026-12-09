import type { VercelRequest, VercelResponse } from '@vercel/node'
import { createPublicKey, verify } from 'node:crypto'

/**
 * Discord HTTP Interactions endpoint (works on Vercel — no Gateway process).
 * Set Discord Developer Portal → Interactions Endpoint URL to:
 *   https://keepclip.vercel.app/api/interactions
 *
 * Env required:
 *   DISCORD_PUBLIC_KEY  (Application Public Key from Discord portal)
 *   CLOUD_READ_WRITE_TOKEN or BLOB_READ_WRITE_TOKEN
 * Optional:
 *   DISCORD_BOT_TOKEN (only if you call Discord REST from here later)
 */
export const config = { maxDuration: 30 }

const CLAIM_URL = 'https://keepclip.vercel.app/discord#connect'

type Interaction = {
  type: number
  id?: string
  token?: string
  data?: { name?: string; options?: Array<{ name: string; type: number; options?: unknown[] }> }
  member?: { user?: { id: string; username: string; global_name?: string } }
  user?: { id: string; username: string; global_name?: string }
  guild_id?: string
}

function getRawBody(req: VercelRequest): string {
  if (typeof req.body === 'string') return req.body
  if (req.body == null) return ''
  return JSON.stringify(req.body)
}

function verifyDiscordRequest(req: VercelRequest, rawBody: string): boolean {
  const publicKey = process.env.DISCORD_PUBLIC_KEY
  if (!publicKey) return false
  const signature = String(req.headers['x-signature-ed25519'] || '')
  const timestamp = String(req.headers['x-signature-timestamp'] || '')
  if (!signature || !timestamp) return false
  try {
    const key = createPublicKey({
      key: Buffer.concat([
        Buffer.from('302a300506032b6570032100', 'hex'),
        Buffer.from(publicKey, 'hex'),
      ]),
      format: 'der',
      type: 'spki',
    })
    return verify(
      null,
      Buffer.from(timestamp + rawBody),
      key,
      Buffer.from(signature, 'hex'),
    )
  } catch (err) {
    console.error('discord verify', err)
    return false
  }
}

function actor(interaction: Interaction) {
  const u = interaction.member?.user || interaction.user
  return {
    id: u?.id || '',
    username: u?.global_name || u?.username || 'user',
  }
}

async function createPairCode(discordUserId: string, discordUsername: string, guildId?: string) {
  const token = process.env.CLOUD_READ_WRITE_TOKEN || process.env.BLOB_READ_WRITE_TOKEN
  if (!token) throw new Error('Blob storage not configured on Vercel')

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
  return { code, expiresAt }
}

async function linkStatus(discordUserId: string) {
  const token = process.env.CLOUD_READ_WRITE_TOKEN || process.env.BLOB_READ_WRITE_TOKEN
  if (!token) return { linked: false }
  try {
    const { list } = await import('@vercel/blob')
    const listed = await list({ prefix: `discord/users/${discordUserId}.json`, token })
    const blob = listed.blobs[0]
    if (!blob?.url) return { linked: false }
    const data = (await (await fetch(blob.url)).json()) as {
      keepclipUserId?: string
      discordUsername?: string
      linkedAt?: string
    }
    return {
      linked: !!data.keepclipUserId,
      keepclipUserId: data.keepclipUserId || null,
      discordUsername: data.discordUsername || null,
      linkedAt: data.linkedAt || null,
    }
  } catch {
    return { linked: false }
  }
}

export default async function handler(req: VercelRequest, res: VercelResponse) {
  if (req.method === 'GET') {
    return res.status(200).json({
      ok: true,
      service: 'keepclip-discord-interactions',
      hint: 'Set Discord Interactions Endpoint URL to this path (POST).',
    })
  }
  if (req.method !== 'POST') return res.status(405).end()

  const rawBody = getRawBody(req)
  if (!verifyDiscordRequest(req, rawBody)) {
    return res.status(401).send('invalid request signature')
  }

  let interaction: Interaction
  try {
    interaction = typeof req.body === 'string' ? JSON.parse(req.body) : req.body
  } catch {
    return res.status(400).json({ error: 'bad json' })
  }

  // PING
  if (interaction.type === 1) {
    return res.status(200).json({ type: 1 })
  }

  // APPLICATION_COMMAND
  if (interaction.type === 2) {
    const root = String(interaction.data?.name || '').toLowerCase()
    const sub =
      interaction.data?.options && interaction.data.options[0]
        ? String((interaction.data.options[0] as { name?: string }).name || '').toLowerCase()
        : ''
    const command = root === 'keepclip' ? sub || 'help' : root
    const user = actor(interaction)

    if (command === 'connect') {
      try {
        const { code, expiresAt } = await createPairCode(user.id, user.username, interaction.guild_id)
        return res.status(200).json({
          type: 4,
          data: {
            flags: 64, // ephemeral
            content:
              `**Keepclip connect code**\n` +
              `\`${code}\`\n\n` +
              `Open ${CLAIM_URL}\n` +
              `Paste the code while signed in (expires <t:${Math.floor(new Date(expiresAt).getTime() / 1000)}:R>).`,
          },
        })
      } catch (err) {
        console.error('connect', err)
        return res.status(200).json({
          type: 4,
          data: {
            flags: 64,
            content: 'Could not create a code. Server storage may not be configured yet.',
          },
        })
      }
    }

    if (command === 'verify' || command === 'status') {
      const st = await linkStatus(user.id)
      if (st.linked) {
        return res.status(200).json({
          type: 4,
          data: {
            flags: 64,
            content: `Linked to Keepclip account \`${st.keepclipUserId}\`${st.linkedAt ? ` since ${st.linkedAt}` : ''}.`,
          },
        })
      }
      return res.status(200).json({
        type: 4,
        data: {
          flags: 64,
          content: `Not linked yet. Run **/keepclip connect**, then paste the code at ${CLAIM_URL}`,
        },
      })
    }

    if (command === 'help' || root === 'keepclip') {
      return res.status(200).json({
        type: 4,
        data: {
          flags: 64,
          content:
            '**Keepclip bot** (runs on keepclip.vercel.app)\n' +
            '`/keepclip connect` — get a 15‑min pairing code\n' +
            '`/keepclip verify` — check if your Discord is linked\n' +
            `Claim page: ${CLAIM_URL}`,
        },
      })
    }

    return res.status(200).json({
      type: 4,
      data: { flags: 64, content: 'Unknown command. Try `/keepclip connect`.' },
    })
  }

  return res.status(200).json({ type: 1 })
}
