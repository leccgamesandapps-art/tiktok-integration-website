/**
 * Keepclip version identity
 *
 * Preferred public label:
 *   V1 A1.4 B1.0
 * Meaning:
 *   V1   = Website Project (WP 1)
 *   A1.4 = Server 1 release 1.0.4 (TikTok / Instagram / Threads + Discord)
 *   B1.0 = Server 2 release 1.0.0 (YouTube + friends chat)
 *
 * Alternate short codes (same meaning):
 *   WP 1 · WS1 1.0.4 · WS2 1.0.0
 */

export const PROJECT = 'V1' as const
/** Website Project number */
export const WP = 1 as const

/** Server 1 track (dashboard — TikTok / Instagram / Threads + Discord) */
export const SERVER1 = 'A1.4' as const
export const WS1 = '1.0.4' as const

/** Server 2 track (yt-dashboard — YouTube + chats) */
export const SERVER2 = 'B1.0' as const
export const WS2 = '1.0.0' as const

/** Combined public release id */
export const RELEASE = 'A1.4 B1.0' as const
export const VERSION = 'V1-A1.4-B1.0' as const
export const VERSION_LABEL = 'Keepclip V1 A1.4 B1.0'
export const VERSION_DETAIL =
  'Website Project 1 · Server 1 1.0.4 (IG / Threads / TikTok + Discord) · Server 2 1.0.0 (YouTube + Chat)' as const

/** Compact alternate: WP 1 · WS1 1.0.4 · WS2 1.0.0 */
export const VERSION_CODES = 'WP 1 · WS1 1.0.4 · WS2 1.0.0' as const

/** TikTok OAuth Connect locked in A1.4 (link-save still works) */
export const TIKTOK_CONNECT_LOCKED = true
