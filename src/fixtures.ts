export type Platform = 'tiktok' | 'instagram'

export type TikTokProfile = {
  username: string
  name: string
  bio: string
  avatarHue: number
  avatarUrl?: string
  followers: number
  following: number
  likes: number
  videoCount: number
  connectedAt: string
}

export type TikTokVideo = {
  videoId: string
  link: string
  caption: string
  username: string
  authorName: string
  publishedAt: string
  duration: number
  hue: number
  views: number
  /** video = one MP4 · library = multi photos (+ optional video) under one link */
  mediaType?: 'video' | 'library' | 'images'
  /** Source network — default tiktok for older saves */
  platform?: Platform
  images?: string[]
  playUrl?: string
  coverUrl?: string
  downloadUrl?: string
}

export const DEMO_TIKTOK_PROFILE: TikTokProfile = {
  username: 'marisol.bakes',
  name: 'Marisol Okafor-Lindqvist',
  bio: 'Sourdough at 4am, plant walks at noon.',
  avatarHue: 18,
  followers: 48213,
  following: 391,
  likes: 1204877,
  videoCount: 286,
  connectedAt: '',
}

export const KNOWN_VIDEOS: TikTokVideo[] = [
  {
    videoId: '7301948822150432042',
    link: 'https://www.tiktok.com/@theo.restores/video/7301948822150432042',
    caption: 'Stripping 70 years of paint off a ferry bench',
    username: 'theo.restores',
    authorName: 'Theo Vantongeren',
    publishedAt: '2026-09-14T17:42:00Z',
    duration: 58,
    hue: 32,
    views: 812400,
    mediaType: 'video',
    platform: 'tiktok',
  },
  {
    videoId: '7288810046021733662',
    link: 'https://www.tiktok.com/@nadiyacooks/video/7288810046021733662',
    caption: "My grandmother's jollof, measured in \"until it smells right\"",
    username: 'nadiyacooks',
    authorName: 'Nadiya Adebayo',
    publishedAt: '2026-08-02T09:15:00Z',
    duration: 74,
    hue: 8,
    views: 2310947,
    mediaType: 'video',
    platform: 'tiktok',
  },
  {
    videoId: '7312200398817460522',
    link: 'https://www.tiktok.com/@kestrel.field/video/7312200398817460522',
    caption: 'A kestrel hovering in 40 km/h wind',
    username: 'kestrel.field',
    authorName: 'Ines Halloran',
    publishedAt: '2026-10-21T06:03:00Z',
    duration: 23,
    hue: 160,
    views: 389112,
    mediaType: 'video',
    platform: 'tiktok',
  },
]

export type LinkParseResult =
  | { ok: true; username: string | null; videoId: string | null; link: string; platform: Platform }
  | { ok: false; reason: string }

export function detectPlatform(raw: string): Platform | null {
  const value = raw.trim().toLowerCase()
  if (!value) return null
  if (value.includes('instagram.com') || value.includes('instagr.am')) return 'instagram'
  if (value.includes('tiktok.com') || value.includes('vm.tiktok') || value.includes('vt.tiktok')) return 'tiktok'
  return null
}

export function parseTikTokLink(raw: string): LinkParseResult {
  const value = raw.trim()
  if (!value) return { ok: false, reason: 'Paste a TikTok link first.' }

  let url: URL
  try {
    url = new URL(value.startsWith('http') ? value : `https://${value}`)
  } catch {
    return { ok: false, reason: 'That is not a valid URL.' }
  }

  const host = url.hostname.replace(/^www\./, '').toLowerCase()
  if (!['tiktok.com', 'vm.tiktok.com', 'vt.tiktok.com', 'm.tiktok.com'].includes(host)) {
    return { ok: false, reason: 'Use a TikTok video or photo link.' }
  }

  const m = url.pathname.match(/\/@([^/]+)\/(video|photo)\/(\d+)/)
  if (m) {
    const kind = m[2]
    return {
      ok: true,
      username: m[1],
      videoId: m[3],
      link: `https://www.tiktok.com/@${m[1]}/${kind}/${m[3]}`,
      platform: 'tiktok',
    }
  }

  const m2 = url.pathname.match(/\/(?:video|photo)\/(\d+)/)
  if (m2) {
    return { ok: true, username: null, videoId: m2[1], link: url.toString(), platform: 'tiktok' }
  }

  if (host === 'vm.tiktok.com' || host === 'vt.tiktok.com' || url.pathname.length > 1) {
    return { ok: true, username: null, videoId: null, link: url.toString(), platform: 'tiktok' }
  }

  return { ok: false, reason: 'Use a TikTok video or photo link.' }
}

export function parseInstagramLink(raw: string): LinkParseResult {
  const value = raw.trim()
  if (!value) return { ok: false, reason: 'Paste an Instagram link first.' }

  let url: URL
  try {
    url = new URL(value.startsWith('http') ? value : `https://${value}`)
  } catch {
    return { ok: false, reason: 'That is not a valid URL.' }
  }

  const host = url.hostname.replace(/^www\./, '').toLowerCase()
  if (host !== 'instagram.com' && host !== 'instagr.am') {
    return { ok: false, reason: 'Use an Instagram post or reel link.' }
  }

  const m = url.pathname.match(/\/(?:p|reel|reels|tv)\/([A-Za-z0-9_-]+)/)
  if (m) {
    const kind = url.pathname.includes('/reel') ? 'reel' : url.pathname.includes('/tv') ? 'tv' : 'p'
    return {
      ok: true,
      username: null,
      videoId: m[1],
      link: `https://www.instagram.com/${kind}/${m[1]}/`,
      platform: 'instagram',
    }
  }

  return { ok: false, reason: 'Use a public Instagram /p/, /reel/, or /tv/ link.' }
}

/** Auto-detect TikTok or Instagram from the pasted URL. */
export function parseAnyLink(raw: string): LinkParseResult {
  const p = detectPlatform(raw)
  if (p === 'instagram') return parseInstagramLink(raw)
  if (p === 'tiktok') return parseTikTokLink(raw)
  // try both messages
  const t = parseTikTokLink(raw)
  if (t.ok) return t
  const i = parseInstagramLink(raw)
  if (i.ok) return i
  return { ok: false, reason: 'Paste a TikTok or Instagram link.' }
}

export async function lookupTikTokVideo(link: string): Promise<TikTokVideo> {
  const parsed = parseTikTokLink(link)
  if (!parsed.ok) throw new Error(parsed.reason)

  let lastError = 'Could not load this TikTok link.'
  for (let attempt = 1; attempt <= 3; attempt++) {
    try {
      const controller = new AbortController()
      const timer = setTimeout(() => controller.abort(), 45000)
      const res = await fetch(`/api/tiktok/resolve?url=${encodeURIComponent(parsed.link)}`, {
        signal: controller.signal,
      })
      clearTimeout(timer)
      const data = (await res.json()) as {
        ok: boolean
        error?: string
        video?: TikTokVideo
      }

      if (res.ok && data.ok && data.video) {
        return { ...data.video, platform: data.video.platform || 'tiktok' }
      }
      lastError = data.error || lastError
      if (res.status >= 500 || /timeout|timed out|failed to resolve/i.test(lastError)) {
        await new Promise((r) => setTimeout(r, 600 * attempt))
        continue
      }
      throw new Error(lastError)
    } catch (e) {
      if (e instanceof Error && e.name === 'AbortError') {
        lastError = 'Request timed out. Try again — photo posts can take a few seconds.'
      } else if (e instanceof Error) {
        lastError = e.message
      }
      await new Promise((r) => setTimeout(r, 600 * attempt))
    }
  }

  throw new Error(lastError)
}

export async function lookupInstagramPost(link: string): Promise<TikTokVideo> {
  const parsed = parseInstagramLink(link)
  if (!parsed.ok) throw new Error(parsed.reason)

  let lastError = 'Could not load this Instagram link.'
  for (let attempt = 1; attempt <= 3; attempt++) {
    try {
      const controller = new AbortController()
      const timer = setTimeout(() => controller.abort(), 45000)
      const res = await fetch(`/api/instagram/resolve?url=${encodeURIComponent(parsed.link)}`, {
        signal: controller.signal,
      })
      clearTimeout(timer)
      const data = (await res.json()) as {
        ok: boolean
        error?: string
        video?: TikTokVideo
      }

      if (res.ok && data.ok && data.video) {
        // Force library for every Instagram save
        return {
          ...data.video,
          platform: 'instagram',
          mediaType: 'library',
        }
      }
      lastError = data.error || lastError
      if (res.status >= 500 || /timeout|timed out|failed to resolve/i.test(lastError)) {
        await new Promise((r) => setTimeout(r, 600 * attempt))
        continue
      }
      throw new Error(lastError)
    } catch (e) {
      if (e instanceof Error && e.name === 'AbortError') {
        lastError = 'Request timed out. Try again.'
      } else if (e instanceof Error) {
        lastError = e.message
      }
      await new Promise((r) => setTimeout(r, 600 * attempt))
    }
  }

  throw new Error(lastError)
}

export async function lookupAnyLink(link: string, platform?: Platform): Promise<TikTokVideo> {
  const p = platform || detectPlatform(link) || 'tiktok'
  if (p === 'instagram') return lookupInstagramPost(link)
  return lookupTikTokVideo(link)
}

export function videoById(id: string): TikTokVideo | undefined {
  return KNOWN_VIDEOS.find((v) => v.videoId === id)
}

/** Multi photo (or photo+video) post — one folder per link. */
export function isLibraryPost(v: Pick<TikTokVideo, 'mediaType' | 'images' | 'platform'>) {
  if (v.platform === 'instagram') return true
  if (v.mediaType === 'library' || v.mediaType === 'images') return true
  return !!(v.images && v.images.length > 0)
}

/** @deprecated use isLibraryPost */
export function isImagePost(v: Pick<TikTokVideo, 'mediaType' | 'images' | 'playUrl' | 'platform'>) {
  return isLibraryPost(v)
}

export function platformOf(v: Pick<TikTokVideo, 'platform' | 'link'>): Platform {
  if (v.platform === 'instagram' || v.platform === 'tiktok') return v.platform
  if (v.link && /instagram\.com|instagr\.am/i.test(v.link)) return 'instagram'
  return 'tiktok'
}
