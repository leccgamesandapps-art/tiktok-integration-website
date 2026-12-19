/**
 * Keepclip version identity — V1 A1.0.4 B1.0.1
 *
 * V1        = Website Project
 * A1.0.4    = Server 1 (Main Cloud) — TikTok / Instagram / Threads + Discord
 * B1.0.1    = Server 2 (Second Cloud) — YouTube + messages / friends
 *
 * One Keepclip account owns both clouds (not shared storage):
 *   Main Cloud  = Server 1 saved clips
 *   Second Cloud = Server 2 YouTube + message cloud
 */

export const PROJECT = 'V1' as const
export const WP = 1 as const

export const SERVER1 = 'A1.0.4' as const
export const WS1 = '1.0.4' as const

export const SERVER2 = 'B1.0.1' as const
export const WS2 = '1.0.1' as const

export const RELEASE = 'A1.0.4 B1.0.1' as const
export const VERSION = 'V1-A1.0.4-B1.0.1' as const
export const VERSION_LABEL = 'Keepclip V1 A1.0.4 B1.0.1'
export const VERSION_DETAIL =
  'One Keepclip account · Main Cloud (Server 1: IG/Threads/TikTok) · Second Cloud (Server 2: YouTube + messages)' as const

/** TikTok OAuth Connect locked (link-save still works) */
export const TIKTOK_CONNECT_LOCKED = true

/** Discord app endpoints */
export const DISCORD_ENDPOINT_BOT1 = 'https://keepclip.vercel.app/api/keepclip-bot1'
export const DISCORD_ENDPOINT_BOT2 = 'https://keepclip.vercel.app/api/keepclip-bot2'
export const DISCORD_ENDPOINT_SHARED = 'https://keepclip.vercel.app/api/interactions'

/** Stacker invite (Manage Roles + send/embed + view) */
export const STACKER_INVITE_URL =
  'https://discord.com/api/oauth2/authorize?client_id=1581138822022959197&permissions=268520448&scope=bot%20applications.commands'

export const KEEPCLIP_INVITE_URL =
  'https://discord.com/api/oauth2/authorize?client_id=1580239810570748028&permissions=2048&scope=bot%20applications.commands'
