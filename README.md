# Keepclip — V1 A1.4 B1.0

Private media archive + Discord bots.

- **Server 1 (A1.4):** `/dashboard` — TikTok / Instagram / Threads link save + Discord link
- **Server 2 (B1.0):** `/yt-dashboard` — YouTube + friends chat scaffold
- **Site:** https://keepclip.vercel.app

## Discord architecture (important)

Slash commands use **HTTP Interactions** on Vercel (`/api/interactions`).

This is **not** a Discord Gateway bot process. The bot will **not** show a permanent green “Online” presence. That is expected on serverless. Commands still work when Discord POSTs interactions to your endpoint.

**Interaction Endpoint URL (both apps):**
```
https://keepclip.vercel.app/api/interactions
```

Register commands (after env vars are set):
```bash
curl -X POST "https://keepclip.vercel.app/api/discord?action=register" \
  -H "Authorization: Bearer $DISCORD_BOT_API_SECRET"
```

## Environment (Vercel)

Required: `DISCORD_PUBLIC_KEY`, `DISCORD_BOT_TOKEN`, `DISCORD_CLIENT_ID`, `DISCORD_GUILD_ID`,
`DISCORD_PUBLIC_KEY_BOT2`, `DISCORD_BOT_TOKEN_BOT2`, `DISCORD_CLIENT_ID_BOT2`,
`CLOUD_READ_WRITE_TOKEN` (or Blob token).

Recommended: `DISCORD_BOT_API_SECRET`, `SESSION_SECRET`.

TikTok OAuth Connect is **locked** in A1.4. Link-save for TikTok posts still uses `/api/tiktok/resolve`.

## Hobby plan limit

Vercel Hobby allows **max 12** serverless functions. Keep API routes under that limit.
