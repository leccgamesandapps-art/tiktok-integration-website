/**
 * Keepclip version identity — V1 A1.0.5 B1.0.1
 *
 * V1        = Website Project
 * A1.0.5    = Server 1 (Main Cloud) — TikTok / Instagram / Threads + Discord
 * B1.0.1    = Server 2 (Second Cloud) — YouTube + messages / friends
 *
 * One Keepclip account → two separated clouds:
 *   Main Cloud  (cloudId_s1) = /dashboard  Server 1
 *   Second Cloud (cloudId_s2) = /yt-dashboard Server 2
 */

export const PROJECT = 'V1' as const
export const WP = 1 as const

export const SERVER1 = 'A1.0.5' as const
export const WS1 = '1.0.5' as const

export const SERVER2 = 'B1.0.1' as const
export const WS2 = '1.0.1' as const

export const RELEASE = 'A1.0.5 B1.0.1' as const
export const VERSION = 'V1-A1.0.5-B1.0.1' as const
export const VERSION_LABEL = 'Keepclip V1 A1.0.5 B1.0.1'
export const VERSION_DETAIL =
  'Main Cloud (S1: IG/Threads/TikTok) · Second Cloud (S2: YouTube + messages) · one account two clouds' as const

export const TIKTOK_CONNECT_LOCKED = true

export const DISCORD_ENDPOINT_BOT1 = 'https://keepclip.vercel.app/api/keepclip-bot1'
export const DISCORD_ENDPOINT_BOT2 = 'https://keepclip.vercel.app/api/keepclip-bot2'
export const DISCORD_ENDPOINT_SHARED = 'https://keepclip.vercel.app/api/interactions'

export const STACKER_INVITE_URL =
  'https://discord.com/api/oauth2/authorize?client_id=1581138822022959197&permissions=268520448&scope=bot%20applications.commands'

export const KEEPCLIP_INVITE_URL =
  'https://discord.com/api/oauth2/authorize?client_id=1580239810570748028&permissions=2048&scope=bot%20applications.commands'
