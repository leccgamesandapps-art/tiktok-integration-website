import type { VercelRequest, VercelResponse } from '@vercel/node'

/**
 * User cloud identity (Server 1 + Server 2).
 * Private tokens stay in Vercel Environment Variables only — never in this store.
 *
 * GET  ?action=get&userId=
 * POST action=ensure  { userId, email?, displayName? }
 * POST action=session { userId, sessionId?, device? }
 * POST action=secrets-meta  → which env secret NAMES are set (not values)
 */

export const config = { maxDuration: 20 }

function blobToken() {
  return process.env.CLOUD_READ_WRITE_TOKEN || process.env.BLOB_READ_WRITE_TOKEN
}

function randomId(prefix: string) {
  const chars = 'abcdefghjkmnpqrstuvwxyz23456789'
  const arr = new Uint8Array(12)
  crypto.getRandomValues(arr)
  let out = prefix
  for (let i = 0; i < 12; i++) out += chars[arr[i] % chars.length]
  return out
}

export default async function handler(req: VercelRequest, res: VercelResponse) {
  res.setHeader('Access-Control-Allow-Origin', '*')
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS')
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type')
  if (req.method === 'OPTIONS') return res.status(204).end()

  const token = blobToken()
  if (!token) return res.status(503).json({ ok: false, error: 'Blob not configured' })

  const action = String(req.query.action || (req.method === 'GET' ? 'get' : '')).toLowerCase()

  try {
    const { list, put } = await import('@vercel/blob')

    if (action === 'get' && req.method === 'GET') {
      const userId = String(req.query.userId || '').trim()
      if (!userId) return res.status(400).json({ ok: false, error: 'userId required' })
      const listed = await list({ prefix: `db/users/${userId}.json`, token })
      if (!listed.blobs[0]?.url) return res.status(200).json({ ok: true, exists: false })
      const data = await (await fetch(listed.blobs[0].url)).json()
      return res.status(200).json({ ok: true, exists: true, user: data })
    }

    if (req.method !== 'POST') return res.status(405).json({ ok: false, error: 'POST only' })
    const body = typeof req.body === 'string' ? JSON.parse(req.body || '{}') : req.body || {}

    if (action === 'ensure') {
      const userId = String(body.userId || '').trim()
      if (!userId) return res.status(400).json({ ok: false, error: 'userId required' })
      const listed = await list({ prefix: `db/users/${userId}.json`, token })
      if (listed.blobs[0]?.url) {
        const data = await (await fetch(listed.blobs[0].url)).json()
        return res.status(200).json({ ok: true, created: false, user: data })
      }
      const user = {
        userId,
        email: body.email || null,
        displayName: body.displayName || null,
        cloudId_s1: randomId('kc1_'),
        cloudId_s2: randomId('kc2_'),
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      }
      await put(`db/users/${userId}.json`, JSON.stringify(user), {
        access: 'public',
        contentType: 'application/json',
        token,
        addRandomSuffix: false,
      })
      await put(`db/cloud/s1/${user.cloudId_s1}.json`, JSON.stringify({ userId, server: 'kc' }), {
        access: 'public',
        contentType: 'application/json',
        token,
        addRandomSuffix: false,
      })
      await put(`db/cloud/s2/${user.cloudId_s2}.json`, JSON.stringify({ userId, server: 'kc-yt' }), {
        access: 'public',
        contentType: 'application/json',
        token,
        addRandomSuffix: false,
      })
      return res.status(200).json({ ok: true, created: true, user })
    }

    if (action === 'session') {
      const userId = String(body.userId || '').trim()
      const sessionId = String(body.sessionId || randomId('sess_')).trim()
      if (!userId) return res.status(400).json({ ok: false, error: 'userId required' })
      const session = {
        sessionId,
        userId,
        device: body.device || null,
        createdAt: new Date().toISOString(),
        lastSeenAt: new Date().toISOString(),
      }
      await put(`db/sessions/${userId}/${sessionId}.json`, JSON.stringify(session), {
        access: 'public',
        contentType: 'application/json',
        token,
        addRandomSuffix: false,
      })
      return res.status(200).json({ ok: true, session })
    }

    if (action === 'secrets-meta') {
      return res.status(200).json({
        ok: true,
        table: 'secrets_env_only',
        note: 'Private tokens live only in Vercel Environment Variables — never returned here',
        rows: [
          { name: 'DISCORD_PUBLIC_KEY', type: 'Key · Public', configured: !!process.env.DISCORD_PUBLIC_KEY },
          {
            name: 'DISCORD_PUBLIC_KEY_BOT2',
            type: 'Key · Public',
            configured: !!process.env.DISCORD_PUBLIC_KEY_BOT2,
          },
          { name: 'DISCORD_BOT_TOKEN', type: 'Token · Private', configured: !!process.env.DISCORD_BOT_TOKEN },
          {
            name: 'DISCORD_BOT_TOKEN_BOT2',
            type: 'Token · Private',
            configured: !!process.env.DISCORD_BOT_TOKEN_BOT2,
          },
          { name: 'DISCORD_CLIENT_ID', type: 'Key · Public', configured: !!process.env.DISCORD_CLIENT_ID },
          {
            name: 'DISCORD_CLIENT_ID_BOT2',
            type: 'Key · Public',
            configured: !!process.env.DISCORD_CLIENT_ID_BOT2,
          },
          {
            name: 'CLOUD_READ_WRITE_TOKEN',
            type: 'Token · Private',
            configured: !!(process.env.CLOUD_READ_WRITE_TOKEN || process.env.BLOB_READ_WRITE_TOKEN),
          },
        ],
      })
    }

    return res.status(400).json({ ok: false, error: 'action=get|ensure|session|secrets-meta' })
  } catch (err) {
    console.error('db cloud', err)
    return res.status(500).json({ ok: false, error: 'db error' })
  }
}
