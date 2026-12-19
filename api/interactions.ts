import type { VercelRequest, VercelResponse } from '@vercel/node'
import { createPublicKey, verify } from 'node:crypto'

/** Required so signature matches Discord's exact bytes (not re-stringified JSON). */
export const config = {
  api: { bodyParser: false },
  maxDuration: 30,
}

const SITE = 'https://keepclip.vercel.app'
const CLAIM_URL = `${SITE}/discord#connect`
const SETTINGS_URL = `${SITE}/dashboard#settings`
const SIGNUP_URL = `${SITE}/start#signup`
const GUILD_ONLY = process.env.DISCORD_GUILD_ID || '1579496280995012728'

type Interaction = {
  type: number
  id?: string
  token?: string
  data?: {
    name?: string
    options?: Array<{
      name: string
      type: number
      value?: string | number | boolean
      options?: Array<{ name: string; type: number; value?: string | number | boolean }>
    }>
  }
  member?: { user?: { id: string; username: string; global_name?: string }; roles?: string[] }
  user?: { id: string; username: string; global_name?: string }
  guild_id?: string
  channel_id?: string
}

type DiscordEmbed = {
  title?: string
  description?: string
  url?: string
  color?: number
  footer?: { text: string }
  thumbnail?: { url: string }
  image?: { url: string }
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

function normalizePublicKey(raw: string | undefined): string {
  if (!raw) return ''
  return raw.trim().replace(/\s+/g, '').toLowerCase()
}

function verifyDiscordRequest(rawBody: string, signature: string, timestamp: string, publicKey: string): boolean {
  if (!signature || !timestamp || !publicKey) return false
  const pk = normalizePublicKey(publicKey)
  const sig = signature.trim().toLowerCase()
  if (!/^[0-9a-f]{64}$/.test(pk)) {
    console.error('discord verify: public key is not 64 hex chars', pk.length)
    return false
  }
  if (!/^[0-9a-f]+$/.test(sig)) {
    console.error('discord verify: signature not hex')
    return false
  }
  try {
    const key = createPublicKey({
      key: Buffer.concat([
        Buffer.from('302a300506032b6570032100', 'hex'),
        Buffer.from(pk, 'hex'),
      ]),
      format: 'der',
      type: 'spki',
    })
    return verify(null, Buffer.from(timestamp + rawBody), key, Buffer.from(sig, 'hex'))
  } catch (err) {
    console.error('discord verify', err)
    return false
  }
}

function keyStatus() {
  const k1 = normalizePublicKey(process.env.DISCORD_PUBLIC_KEY || process.env.DISCORD_PUBLIC_KEY_BOT1)
  const k2 = normalizePublicKey(process.env.DISCORD_PUBLIC_KEY_BOT2 || process.env.DISCORD_PUBLIC_KEY_STACKER)
  return {
    keepclipKey: k1.length === 64,
    stackerKey: k2.length === 64,
    keysEqual: k1.length === 64 && k2.length === 64 && k1 === k2,
  }
}

function actor(interaction: Interaction) {
  const u = interaction.member?.user || interaction.user
  return { id: u?.id || '', username: u?.global_name || u?.username || 'user' }
}

function ephemeral(content: string) {
  return { type: 4, data: { flags: 64, content } }
}

function blobToken() {
  return process.env.CLOUD_READ_WRITE_TOKEN || process.env.BLOB_READ_WRITE_TOKEN
}

async function linkStatus(discordUserId: string) {
  const token = blobToken()
  if (!token) return { linked: false as const }
  try {
    const { list } = await import('@vercel/blob')
    const listed = await list({ prefix: `discord/users/${discordUserId}.json`, token })
    const blob = listed.blobs[0]
    if (!blob?.url) return { linked: false as const }
    const data = (await (await fetch(blob.url)).json()) as {
      keepclipUserId?: string | null
      discordUsername?: string
      linkedAt?: string
    }
    if (!data.keepclipUserId) return { linked: false as const }
    return {
      linked: true as const,
      keepclipUserId: data.keepclipUserId,
      discordUsername: data.discordUsername || null,
      linkedAt: data.linkedAt || null,
    }
  } catch {
    return { linked: false as const }
  }
}

async function createPairCode(discordUserId: string, discordUsername: string, guildId?: string) {
  const token = blobToken()
  if (!token) throw new Error('Blob storage not configured')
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

async function disconnect(discordUserId: string) {
  const token = blobToken()
  if (!token) throw new Error('Blob not configured')
  const st = await linkStatus(discordUserId)
  if (!st.linked) return { wasLinked: false as const }
  const { put } = await import('@vercel/blob')
  const keepclipUserId = st.keepclipUserId
  await put(
    `discord/users/${discordUserId}.json`,
    JSON.stringify({
      discordUserId,
      discordUsername: st.discordUsername,
      keepclipUserId: null,
      linkedAt: null,
      disconnectedAt: new Date().toISOString(),
      claimed: false,
    }),
    { access: 'public', contentType: 'application/json', token, addRandomSuffix: false },
  )
  if (keepclipUserId) {
    await put(
      `discord/keepclip/${keepclipUserId}.json`,
      JSON.stringify({ keepclipUserId, discordUserId: null, disconnectedAt: new Date().toISOString() }),
      { access: 'public', contentType: 'application/json', token, addRandomSuffix: false },
    )
  }
  return { wasLinked: true as const, keepclipUserId }
}

function subOptions(interaction: Interaction) {
  const sub = interaction.data?.options?.[0]
  const map: Record<string, string> = {}
  if (sub?.options) {
    for (const o of sub.options) {
      if (o.value != null) map[o.name] = String(o.value)
    }
  }
  return map
}

async function lookupYourCode(ownerId: string, yourCode: string) {
  const code = yourCode.trim().toLowerCase().replace(/[^a-z0-9_-]/g, '')
  const token = blobToken()
  if (!token) return null
  const { list } = await import('@vercel/blob')
  const listed = await list({ prefix: `share/yourcode/${ownerId}/${code}.json`, token })
  const blob = listed.blobs[0]
  if (!blob?.url) return null
  return (await (await fetch(blob.url)).json()) as {
    yourCode: string
    shareCode?: string
    shareUrl?: string
    caption?: string
    mediaType?: string
    images?: string[]
    playUrl?: string
    coverUrl?: string
    permanentPlayUrl?: string
  }
}

export default async function handler(req: VercelRequest, res: VercelResponse) {
  const botHint = String(req.query.bot || '').toLowerCase()
  const forceKeepclip = botHint === 'keepclip' || botHint === 'bot1' || botHint === '1'
  const forceStacker = botHint === 'stacker' || botHint === 'bot2' || botHint === '2'

  if (req.method === 'GET') {
    const ks = keyStatus()
    return res.status(200).json({
      ok: true,
      service: 'keepclip-discord-interactions',
      bots: ['keepclip', 'stacker'],
      mode: forceStacker ? 'stacker-only' : forceKeepclip ? 'keepclip-only' : 'dual',
      keysConfigured: ks,
      endpoints: {
        shared: 'https://keepclip.vercel.app/api/interactions',
        keepclipOnly: 'https://keepclip.vercel.app/api/keepclip-bot1',
        stackerOnly: 'https://keepclip.vercel.app/api/keepclip-bot2',
      },
      hint:
        'Bot1: /api/interactions or /api/keepclip-bot1. Bot2 Stacker: set Interaction Endpoint to /api/keepclip-bot2 (Stacker public key only).',
    })
  }
  if (req.method !== 'POST') return res.status(405).end()

  let rawBody: string
  try {
    rawBody = await readRawBody(req)
  } catch (err) {
    console.error('read body', err)
    return res.status(400).send('bad body')
  }

  const keyBot1 = normalizePublicKey(process.env.DISCORD_PUBLIC_KEY || process.env.DISCORD_PUBLIC_KEY_BOT1)
  const keyBot2 = normalizePublicKey(process.env.DISCORD_PUBLIC_KEY_BOT2 || process.env.DISCORD_PUBLIC_KEY_STACKER)
  const signature = String(req.headers['x-signature-ed25519'] || '')
  const timestamp = String(req.headers['x-signature-timestamp'] || '')

  if (!signature || !timestamp) {
    return res.status(401).send('missing signature headers')
  }

  if (forceStacker && !keyBot2) {
    console.error('Stacker-only path but DISCORD_PUBLIC_KEY_BOT2 missing or invalid')
    return res.status(500).send('stacker public key not configured')
  }
  if (forceKeepclip && !keyBot1) {
    console.error('Keepclip-only path but DISCORD_PUBLIC_KEY missing or invalid')
    return res.status(500).send('keepclip public key not configured')
  }
  if (!forceStacker && !forceKeepclip && !keyBot1 && !keyBot2) {
    console.error('DISCORD_PUBLIC_KEY / DISCORD_PUBLIC_KEY_BOT2 missing')
    return res.status(500).send('public key not configured')
  }

  let bot: 'keepclip' | 'stacker' | null = null

  if (forceStacker) {
    if (verifyDiscordRequest(rawBody, signature, timestamp, keyBot2)) bot = 'stacker'
  } else if (forceKeepclip) {
    if (verifyDiscordRequest(rawBody, signature, timestamp, keyBot1)) bot = 'keepclip'
  } else {
    // Shared: Bot1 first (preserve working verification), then Stacker
    if (keyBot1 && verifyDiscordRequest(rawBody, signature, timestamp, keyBot1)) bot = 'keepclip'
    else if (keyBot2 && verifyDiscordRequest(rawBody, signature, timestamp, keyBot2)) bot = 'stacker'
  }

  if (!bot) {
    console.error('invalid discord signature', {
      forceStacker,
      forceKeepclip,
      hasKey1: keyBot1.length === 64,
      hasKey2: keyBot2.length === 64,
      keysEqual: keyBot1.length === 64 && keyBot1 === keyBot2,
    })
    return res.status(401).send('invalid request signature')
  }

  let interaction: Interaction
  try {
    interaction = JSON.parse(rawBody) as Interaction
  } catch {
    return res.status(400).json({ error: 'bad json' })
  }

  if (interaction.type === 1) {
    return res.status(200).json({ type: 1 })
  }

  if (bot === 'stacker' && interaction.type === 2) {
    const GUILD_ID = GUILD_ONLY
    const CHANNEL_ID = '1581162743111614586'
    const ROLE_REQUIRED = '1581136104529207367'
    const ROLE_FAN_XSCC = '1581136587104985098'
    const name = String(interaction.data?.name || '').toLowerCase()
    const channelId = interaction.channel_id || ''
    const roles = interaction.member?.roles || []
    const userId = interaction.member?.user?.id || interaction.user?.id || ''
    const inChannel = channelId === CHANNEL_ID
    const hasRequired = roles.includes(ROLE_REQUIRED)

    if (interaction.guild_id && interaction.guild_id !== GUILD_ID) {
      return res.status(200).json(ephemeral('This bot only works in the official Keepclip server.'))
    }

    async function stackerRest(method: string, path: string) {
      const token = process.env.DISCORD_BOT_TOKEN_BOT2 || process.env.DISCORD_BOT_TOKEN || ''
      if (!token) throw new Error('no stacker token')
      const r = await fetch('https://discord.com/api/v10' + path, {
        method,
        headers: { Authorization: 'Bot ' + token, 'Content-Type': 'application/json' },
      })
      if (!r.ok) throw new Error(String(r.status))
    }

    if (name === 'xscc' || name === 'xyrenesopiacasiacalixterio') {
      if (!inChannel) return res.status(200).json(ephemeral('Use this command in <#' + CHANNEL_ID + '> only.'))
      if (!hasRequired) return res.status(200).json(ephemeral('You needed to ask owner to give this role one to you'))
      try {
        await stackerRest('PUT', '/guilds/' + GUILD_ID + '/members/' + userId + '/roles/' + ROLE_FAN_XSCC)
        return res.status(200).json({
          type: 4,
          data: {
            embeds: [{
              title: 'Role granted',
              description: 'You have been given the **Xyrene Sopia Casia Calixterio** role!',
              color: 0xeb459e,
            }],
          },
        })
      } catch (e) {
        console.error('stacker role', e)
        return res.status(200).json(ephemeral('Could not assign role. Need Manage Roles; bot role above fan role.'))
      }
    }
    if (name === 'fanstacker') {
      if (!inChannel) return res.status(200).json(ephemeral('Use this command in <#' + CHANNEL_ID + '> only.'))
      if (!hasRequired) return res.status(200).json(ephemeral('You needed to ask owner to give this role one to you'))
      return res.status(200).json({
        type: 4,
        data: {
          embeds: [{
            title: 'Fan Role Commands',
            description: '**/xscc** — claim Xyrene Sopia Casia Calixterio',
            color: 0x57f287,
          }],
        },
      })
    }
    if (name === 'help' || name === 'stackerhelp') {
      if (!inChannel) return res.status(200).json(ephemeral('Use this command in <#' + CHANNEL_ID + '> only.'))
      if (!hasRequired) return res.status(200).json(ephemeral('You needed to ask owner to give this role one to you'))
      return res.status(200).json({
        type: 4,
        data: {
          embeds: [{
            title: 'Bot Commands — Keepclip(Stacker)',
            description: '`/help` · `/fanstacker` · `/xscc` — verification channel only',
            color: 0x5865f2,
          }],
        },
      })
    }
    return res.status(200).json(ephemeral('Unknown Stacker command. Try `/help`.'))
  }

  if (interaction.type === 2) {
    const root = String(interaction.data?.name || '').toLowerCase()
    const sub =
      interaction.data?.options && interaction.data.options[0]
        ? String(interaction.data.options[0].name || '').toLowerCase()
        : ''
    const command = root === 'keepclip' ? sub || 'help' : root
    const user = actor(interaction)
    const opts = subOptions(interaction)

    if (interaction.guild_id && interaction.guild_id !== GUILD_ONLY) {
      return res.status(200).json(ephemeral('Keepclip bot only works in the official server.'))
    }

    if (command === 'connect') {
      const st = await linkStatus(user.id)
      if (st.linked) {
        return res.status(200).json(
          ephemeral(
            `You are **already connected** to Keepclip account \`${st.keepclipUserId}\`.\n` +
              `Use **/keepclip disconnect** first if you want to link a different account.\n` +
              `Manage link: ${SETTINGS_URL}`,
          ),
        )
      }
      try {
        const { code, expiresAt } = await createPairCode(user.id, user.username, interaction.guild_id)
        return res.status(200).json(
          ephemeral(
            `**Keepclip connect code**\n` +
              `\`${code}\`\n\n` +
              `**Have an account?** Paste the code here:\n${CLAIM_URL}\n` +
              `Or open Settings: ${SETTINGS_URL}\n\n` +
              `**No account yet?** Sign up first:\n${SIGNUP_URL}\n` +
              `Then return to Settings / Discord connect.\n\n` +
              `Code expires <t:${Math.floor(new Date(expiresAt).getTime() / 1000)}:R>.`,
          ),
        )
      } catch (err) {
        console.error('connect', err)
        return res.status(200).json(ephemeral('Could not create a code. Server storage may not be ready.'))
      }
    }

    if (command === 'disconnect') {
      try {
        const result = await disconnect(user.id)
        if (!result.wasLinked) {
          return res.status(200).json(
            ephemeral(
              `You are **not connected** to any Keepclip account.\n` +
                `Run **/keepclip connect** to link one.\n` +
                `Sign up: ${SIGNUP_URL} · Settings: ${SETTINGS_URL}`,
            ),
          )
        }
        return res.status(200).json(
          ephemeral(
            `Disconnected from Keepclip account \`${result.keepclipUserId}\`.\n` +
              `Run **/keepclip connect** anytime to link again.`,
          ),
        )
      } catch (err) {
        console.error('disconnect', err)
        return res.status(200).json(ephemeral('Could not disconnect. Try again later.'))
      }
    }

    if (command === 'verify' || command === 'status') {
      const st = await linkStatus(user.id)
      if (st.linked) {
        return res.status(200).json(
          ephemeral(
            `Linked to Keepclip \`${st.keepclipUserId}\`${st.linkedAt ? ` since ${st.linkedAt}` : ''}.\n` +
              `Settings: ${SETTINGS_URL}`,
          ),
        )
      }
      return res.status(200).json(
        ephemeral(
          `Not linked.\n**/keepclip connect** → paste code at ${CLAIM_URL}\n` +
            `No account? ${SIGNUP_URL}`,
        ),
      )
    }

    if (command === 'share') {
      let targetName = (opts.username || opts.user || '').trim()
      if (/^(all|everyone|@everyone|\*)$/i.test(targetName)) targetName = ''
      const yourCode = (opts.yourcode || opts.code || '').trim()
      if (!yourCode) {
        return res.status(200).json(
          ephemeral(
            'Usage:\n' +
              '`/keepclip share yourcode:<code>` — post for **everyone**\n' +
              '`/keepclip share username:<name> yourcode:<code>` — mention a user',
          ),
        )
      }
      const st = await linkStatus(user.id)
      if (!st.linked || !st.keepclipUserId) {
        return res.status(200).json(
          ephemeral(
            `Connect Keepclip first.\n**/keepclip connect** → ${CLAIM_URL}\n` +
              `Then **/keepclip verify**, then share again.`,
          ),
        )
      }
      const item = await lookupYourCode(st.keepclipUserId, yourCode)
      if (!item) {
        return res.status(200).json(
          ephemeral(
            `YourCode \`${yourCode}\` was not found on your linked Keepclip account.\n` +
              `In the website **Saved** list, open an item → **Share** → save a YourCode.`,
          ),
        )
      }
      let shareUrl = item.shareCode ? `${SITE}/share/kc/${item.shareCode}` : item.shareUrl || SITE
      const kind = item.mediaType === 'library' || (item.images && item.images.length) ? 'Library' : 'Video'
      const caption = (item.caption || 'Saved on Keepclip').slice(0, 180)
      const who = targetName ? `for **${targetName}** ` : 'for **everyone** '
      const thumb = item.coverUrl || item.permanentPlayUrl || item.playUrl || (item.images && item.images[0]) || ''

      const embed: DiscordEmbed = {
        title: `Keepclip ${kind}`,
        description: `${who}· ${caption}`,
        url: shareUrl,
        color: 0xe0502a,
        footer: { text: `YourCode: ${item.yourCode}` },
      }
      if (thumb && /^https?:\/\//i.test(thumb)) {
        embed.thumbnail = { url: thumb }
        if (/\.(jpg|jpeg|png|webp|gif)(\?|$)/i.test(thumb) || /blob|vercel/i.test(thumb)) {
          embed.image = { url: thumb }
        }
      }

      return res.status(200).json({
        type: 4,
        data: {
          content: `**Keepclip ${kind}** ${who}· YourCode \`${item.yourCode}\`\n${shareUrl}`,
          embeds: [embed],
        },
      })
    }

    if (command === 'yt_share' || command === 'yt-share') {
      let targetName = (opts.username || opts.user || '').trim()
      if (/^(all|everyone|@everyone|\*)$/i.test(targetName)) targetName = ''
      const your2 = (opts.your2code || opts.yourcode || opts.code || '').trim()
      if (!your2) {
        return res.status(200).json(
          ephemeral(
            'Usage (Server 2):\n`/keepclip yt_share your2code:<code>`\nYour2Code is not the same as Server 1 YourCode.',
          ),
        )
      }
      const st = await linkStatus(user.id)
      if (!st.linked || !st.keepclipUserId) {
        return res.status(200).json(ephemeral('Connect Keepclip first: **/keepclip connect**'))
      }
      let item: Awaited<ReturnType<typeof lookupYourCode>> = null
      try {
        const token = blobToken()
        if (token) {
          const { list } = await import('@vercel/blob')
          const listed = await list({
            prefix: `share/your2code/${st.keepclipUserId}/${your2.toLowerCase()}.json`,
            token,
          })
          if (listed.blobs[0]?.url) item = await (await fetch(listed.blobs[0].url)).json()
        }
      } catch (e) {
        console.error('yt_share', e)
      }
      if (!item) {
        return res.status(200).json(ephemeral('Your2Code not found on Server 2. Save it in yt-dashboard first.'))
      }
      const shareUrl = item.shareCode ? `${SITE}/share/kc-yt/${item.shareCode}` : item.shareUrl || SITE
      const who = targetName ? `for **${targetName}** ` : 'for **everyone** '
      return res.status(200).json({
        type: 4,
        data: {
          content: `**Keepclip YT** ${who}· Your2Code \`${your2}\`\n${shareUrl}`,
          embeds: [{
            title: 'Keepclip Secret Cloud (Server 2)',
            description: `${who}· ${(item.caption || 'YT share').slice(0, 180)}`,
            url: shareUrl,
            color: 0xff0000,
            footer: { text: `Your2Code: ${your2}` },
          }],
        },
      })
    }

    if (command === 'help' || !command) {
      return res.status(200).json(
        ephemeral(
          '**Keepclip commands**\n' +
            '`/keepclip connect` · `/keepclip verify` · `/keepclip disconnect`\n' +
            '`/keepclip share yourcode:<code>` [username optional]\n' +
            '`/keepclip yt_share your2code:<code>` [username optional]\n' +
            `S1: ${SITE}/share/kc/<code> · S2: ${SITE}/share/kc-yt/<code>`,
        ),
      )
    }

    return res.status(200).json(ephemeral('Unknown command. Try `/keepclip help`.'))
  }

  return res.status(200).json({ type: 1 })
}
