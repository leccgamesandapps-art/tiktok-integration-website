import type { VercelRequest, VercelResponse } from '@vercel/node'

/**
 * Website claims a pairing code while user is logged into Keepclip.
 * Body: { code, keepclipUserId, keepclipEmail?, keepclipDisplayName? }
 */
export default async function handler(req: VercelRequest, res: VercelResponse) {
  res.setHeader('Access-Control-Allow-Origin', '*')
  res.setHeader('Access-Control-Allow-Methods', 'POST, OPTIONS')
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type')
  if (req.method === 'OPTIONS') return res.status(204).end()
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
  if (!keepclipUserId) {
    return res.status(400).json({ ok: false, error: 'Log in to Keepclip first.' })
  }

  const token = process.env.CLOUD_READ_WRITE_TOKEN || process.env.BLOB_READ_WRITE_TOKEN
  if (!token) {
    return res.status(503).json({ ok: false, error: 'Server storage not configured' })
  }

  try {
    const { list, put } = await import('@vercel/blob')

    const listed = await list({ prefix: `discord/codes/${code}.json`, token })
    const blob = listed.blobs.find((b) => b.pathname.endsWith(`${code}.json`))
    if (!blob?.url) {
      return res.status(404).json({ ok: false, error: 'Code not found. Run /keepclip connect in Discord again.' })
    }

    const raw = await fetch(blob.url)
    if (!raw.ok) {
      return res.status(404).json({ ok: false, error: 'Code not found or expired.' })
    }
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
      allowOverwrite: true,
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
      {
        access: 'public',
        contentType: 'application/json',
        token,
        addRandomSuffix: false,
        allowOverwrite: true,
      },
    )
    await put(
      `discord/keepclip/${keepclipUserId}.json`,
      JSON.stringify({
        keepclipUserId,
        discordUserId: data.discordUserId,
        discordUsername: data.discordUsername || null,
        linkedAt: linked.claimedAt,
      }),
      {
        access: 'public',
        contentType: 'application/json',
        token,
        addRandomSuffix: false,
        allowOverwrite: true,
      },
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
