/** Standardized media extraction result (all platforms). */

export type Platform = 'tiktok' | 'instagram' | 'threads'

export type MediaKind = 'image' | 'video'

export type ExtractionStatus =
  | 'ok'
  | 'partial'
  | 'unsupported_url'
  | 'private'
  | 'auth_required'
  | 'media_unavailable'
  | 'extraction_failed'
  | 'download_failed'

export type MediaItem = {
  original_media_url: string
  thumbnail_url?: string
  media_type: MediaKind
  position: number
  download_status: 'pending' | 'ok' | 'failed' | 'skipped'
  storage_url?: string
}

export type ExtractedPost = {
  platform: Platform
  original_post_url: string
  canonical_post_url: string
  username: string
  authorName: string
  caption: string
  published_at: string
  /** Classification for Keepclip UI */
  media_type: 'video' | 'library'
  media_count: number
  media_items: MediaItem[]
  extraction_status: ExtractionStatus
  extraction_note?: string
  /** Compat with existing TikTokVideo shape */
  videoId: string
  images: string[]
  playUrl?: string
  coverUrl?: string
  downloadUrl?: string
  duration: number
  views: number
  hue: number
}

export type ExtractError = {
  ok: false
  error: string
  code: ExtractionStatus
}

export type ExtractResult = { ok: true; post: ExtractedPost } | ExtractError
