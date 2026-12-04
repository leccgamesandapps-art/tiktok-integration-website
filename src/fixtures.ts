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
  /** video = one MP4 · library = multi photos (+ optional video) under one TikTok link */
  mediaType?: 'video' | 'library' | 'images'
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
  },
  {
    videoId: '7288810046021733662',
    link: 'https://www.tiktok.com/@nadiyacooks/video/7288810046021733662',
    caption: 'My grandmother’s jollof, measured in “until it smells right”',
    username: 'nadiyacooks',
    authorName: 'Nadiya Adebayo',
    publishedAt: '2026-08-02T09:15:00Z',
    duration: 74,
    hue: 8,
    views: 2310947,
    mediaType: 'video',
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
  },
]

export type LinkParseResult =
  | { ok: true; username: string | null; videoId: string | null; link: string }
  | { ok: false; reason: string }

export function parseTikTokLink(raw: string): LinkParseResult {
  const value = raw.trim()
  if (!value) return { ok: false, reason: 'Paste a TikTok link first.' }

  let url: URL
  try {
    url = new URL(value.startsWith('http') ? value : `https://${value}`)
  } catch {
    return { ok: false, reason: 'That doesn’t look like a link.' }
  }

  const host = url.hostname.replace(/^www\.|^m\./, '').toLowerCase()
  if (!host.includes('tiktok.com')) {
    return { ok: false, reason: 'Only tiktok.com links can be saved.' }
  }

  const m = url.pathname.match(/@([\w.-]+)\/(?:video|photo)\/(\d+)/)
  if (m) {
    const kind = url.pathname.includes('/photo/') ? 'photo' : 'video'
    return {
      ok: true,
      username: m[1],
      videoId: m[2],
      link: `https://www.tiktok.com/@${m[1]}/${kind}/${m[2]}`,
    }
  }

  const m2 = url.pathname.match(/\/(?:video|photo)\/(\d+)/)
  if (m2) {
    return { ok: true, username: null, videoId: m2[1], link: url.toString() }
  }

  // Short links (vt/vm) — server expands them
  if (host === 'vm.tiktok.com' || host === 'vt.tiktok.com' || url.pathname.length > 1) {
    return { ok: true, username: null, videoId: null, link: url.toString() }
  }

  return { ok: false, reason: 'Use a TikTok video or photo link.' }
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
        return data.video
      }
      lastError = data.error || lastError
      // retry on transient server failures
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

export function videoById(id: string): TikTokVideo | undefined {
  return KNOWN_VIDEOS.find((v) => v.videoId === id)
}

/** Multi photo (or photo+video) post — one folder per TikTok link. */
export function isLibraryPost(v: Pick<TikTokVideo, 'mediaType' | 'images'>) {
  if (v.mediaType === 'library' || v.mediaType === 'images') return true
  return !!(v.images && v.images.length > 0)
}

/** @deprecated use isLibraryPost */
export function isImagePost(v: Pick<TikTokVideo, 'mediaType' | 'images' | 'playUrl'>) {
  return isLibraryPost(v)
}
