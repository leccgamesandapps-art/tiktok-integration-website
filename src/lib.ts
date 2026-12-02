import { useEffect, useState, useSyncExternalStore } from 'react'
import { DEMO_TIKTOK_PROFILE, isLibraryPost, type TikTokProfile, type TikTokVideo } from './fixtures'
import { generateTotpSecret, verifyTotp } from './totp'
import { hashPassword, packPassword, verifyPassword } from './crypto'
import {
  archiveToUserCloud,
  deleteCloudFiles,
  loadRemoteCloudIndex,
  resolvePlayableUrl,
} from './mediaStore'

export function useHash() {
  const [hash, setHash] = useState(() => decodeURIComponent(location.hash.slice(1)))
  useEffect(() => {
    const on = () => setHash(decodeURIComponent(location.hash.slice(1)))
    window.addEventListener('hashchange', on)
    return () => window.removeEventListener('hashchange', on)
  }, [])
  return hash
}
export const go = (hash: string) => {
  location.hash = hash
}

export const fmtDate = (iso: string) =>
  new Date(iso).toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' })
export const fmtDateTime = (iso: string) =>
  new Date(iso).toLocaleString(undefined, {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  })
export const fmtCount = (n: number) =>
  n >= 1e6 ? `${(n / 1e6).toFixed(1)}M` : n >= 1e4 ? `${(n / 1e3).toFixed(1)}K` : n.toLocaleString()
export const fmtDuration = (s: number) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`
export const slug = (s: string) =>
  s
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[^\w\s-]/g, '')
    .trim()
    .replace(/[\s_]+/g, '-')
    .slice(0, 48)
    .replace(/-+$/, '')

export const savedHash = (v: { videoId: string }) => `saved_${v.videoId}`

export function openTikTok(link: string) {
  try {
    const url = new URL(link.startsWith('http') ? link : `https://${link}`)
    const host = url.hostname.replace(/^www\.|^m\./, '')
    if (!['tiktok.com', 'vm.tiktok.com', 'vt.tiktok.com'].includes(host)) {
      window.open(link, '_blank', 'noopener,noreferrer')
      return
    }
    const match = url.pathname.match(/\/(?:video|photo)\/(\d+)/)
    if (match) {
      const deep = `snssdk1233://aweme/detail/${match[1]}`
      const a = document.createElement('a')
      a.href = deep
      a.style.display = 'none'
      document.body.appendChild(a)
      a.click()
      document.body.removeChild(a)
      setTimeout(() => window.open(link, '_blank', 'noopener,noreferrer'), 900)
      return
    }
  } catch {
    // ignore
  }
  window.open(link, '_blank', 'noopener,noreferrer')
}

export function generateAuthCode(): string {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'
  let out = ''
  const arr = new Uint8Array(8)
  crypto.getRandomValues(arr)
  for (let i = 0; i < 8; i++) out += chars[arr[i] % chars.length]
  return out
}

export type User = {
  id: string
  email: string | null
  displayName: string
  createdAt: string
  signInMethod: 'email' | 'tiktok'
  password?: string
  authCode?: string
  totpSecret?: string
  totpEnabled?: boolean
  lastRecoveryAt?: string
  tiktok: TikTokProfile | null
}
export type SavedVideo = TikTokVideo & {
  savedAt: string
  sourceRemoved: boolean
  sizeMB: number
  ownerId: string
  /** Permanent Vercel Blob URL when archived */
  permanentPlayUrl?: string
  permanentCoverUrl?: string
  remoteSynced?: boolean
}

type AccountVault = {
  user: User
  saved: SavedVideo[]
}

type Vault = {
  version: 3
  sessionUserId: string | null
  accounts: Record<string, AccountVault>
}

type PublicState = { user: User | null; saved: SavedVideo[] }

const KEY = 'keepclip.cloud.v3'
const LEGACY_KEYS = ['keepclip.cloud.v2', 'keepclip.preview.v1', 'keepclip.cloud.v1']

function accountKeyForUser(u: Pick<User, 'id' | 'email' | 'signInMethod' | 'tiktok'>): string {
  if (u.email) return `email:${u.email.trim().toLowerCase()}`
  if (u.tiktok?.username) return `tt:${u.tiktok.username.toLowerCase()}`
  return `id:${u.id}`
}

function emptyVault(): Vault {
  return { version: 3, sessionUserId: null, accounts: {} }
}

function migrateLegacy(): Vault | null {
  for (const oldKey of LEGACY_KEYS) {
    const old = localStorage.getItem(oldKey)
    if (!old) continue
    try {
      const parsed = JSON.parse(old) as { user?: User | null; saved?: SavedVideo[] }
      if (!parsed || typeof parsed !== 'object') continue
      const vault = emptyVault()
      if (parsed.user) {
        const key = accountKeyForUser(parsed.user)
        const saved = (Array.isArray(parsed.saved) ? parsed.saved : []).map((v) => ({
          ...v,
          ownerId: parsed.user!.id,
        }))
        vault.accounts[key] = { user: parsed.user, saved }
        vault.sessionUserId = key
      }
      localStorage.setItem(KEY, JSON.stringify(vault))
      return vault
    } catch {
      // ignore
    }
  }
  return null
}

function loadVault(): Vault {
  try {
    const raw = localStorage.getItem(KEY)
    if (raw) {
      const parsed = JSON.parse(raw) as Vault
      if (parsed?.version === 3 && parsed.accounts) return parsed
    }
    const migrated = migrateLegacy()
    if (migrated) return migrated
  } catch {}
  return emptyVault()
}

function persist(vault: Vault) {
  try {
    localStorage.setItem(KEY, JSON.stringify(vault))
  } catch (e) {
    console.error('Keepclip could not write cloud vault', e)
  }
}

function scrubBlobUrls(v: SavedVideo): SavedVideo {
  const clean = { ...v }
  if (clean.playUrl?.startsWith('blob:')) clean.playUrl = clean.permanentPlayUrl || undefined
  if (clean.downloadUrl?.startsWith('blob:')) clean.downloadUrl = clean.permanentPlayUrl || clean.playUrl
  if (clean.coverUrl?.startsWith('blob:')) clean.coverUrl = clean.permanentCoverUrl || undefined
  if (Array.isArray(clean.images)) {
    clean.images = clean.images.filter((u) => u && !u.startsWith('blob:'))
  }
  return clean
}

function toPublic(vault: Vault): PublicState {
  if (!vault.sessionUserId) return { user: null, saved: [] }
  const acc = vault.accounts[vault.sessionUserId]
  if (!acc) return { user: null, saved: [] }
  const saved = acc.saved
    .filter((v) => !v.ownerId || v.ownerId === acc.user.id)
    .map(scrubBlobUrls)
  return { user: acc.user, saved }
}

let vault: Vault = loadVault()
let state: PublicState = toPublic(vault)
const listeners = new Set<() => void>()

function commit(next: Vault) {
  vault = next
  state = toPublic(vault)
  persist(vault)
  listeners.forEach((l) => l())
}

const subscribe = (l: () => void) => {
  listeners.add(l)
  return () => listeners.delete(l)
}
export const useStore = () => useSyncExternalStore(subscribe, () => state)

export function peekStore(): PublicState {
  return state
}

function requireUser(): { key: string; acc: AccountVault } | null {
  if (!vault.sessionUserId) return null
  const acc = vault.accounts[vault.sessionUserId]
  if (!acc?.user) return null
  return { key: vault.sessionUserId, acc }
}

const connectedProfile = (): TikTokProfile => ({ ...DEMO_TIKTOK_PROFILE, connectedAt: new Date().toISOString() })

function hueFromString(s: string) {
  let h = 0
  for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) >>> 0
  return h % 360
}

function upsertAccount(user: User, saved?: SavedVideo[]) {
  const key = accountKeyForUser(user)
  const existing = vault.accounts[key]
  const nextSaved =
    saved ??
    (existing?.saved || []).map((v) => ({ ...v, ownerId: v.ownerId || user.id }))
  const next: Vault = {
    ...vault,
    sessionUserId: key,
    accounts: {
      ...vault.accounts,
      [key]: {
        user,
        saved: nextSaved.filter((v) => !v.ownerId || v.ownerId === user.id).map(scrubBlobUrls),
      },
    },
  }
  commit(next)
}

export function applyTikTokProfile(raw: {
  openId?: string
  username: string
  name: string
  bio?: string
  avatarUrl?: string
  connectedAt?: string
}) {
  const profile: TikTokProfile = {
    username: raw.username,
    name: raw.name,
    bio: raw.bio || '',
    avatarHue: hueFromString(raw.username || raw.name),
    avatarUrl: raw.avatarUrl,
    followers: 0,
    following: 0,
    likes: 0,
    videoCount: 0,
    connectedAt: raw.connectedAt || new Date().toISOString(),
  }

  const session = requireUser()
  if (session) {
    const user: User = {
      ...session.acc.user,
      displayName: profile.name,
      signInMethod: session.acc.user.signInMethod || 'tiktok',
      tiktok: profile,
    }
    upsertAccount(user, session.acc.saved)
    return
  }

  const user: User = {
    id: raw.openId || crypto.randomUUID(),
    email: null,
    displayName: profile.name,
    createdAt: new Date().toISOString(),
    signInMethod: 'tiktok',
    authCode: generateAuthCode(),
    tiktok: profile,
  }
  const key = accountKeyForUser(user)
  const existing = vault.accounts[key]
  upsertAccount(user, existing?.saved || [])
}

function estimateSizeMB(v: TikTokVideo): number {
  if (isLibraryPost(v)) {
    const n = (v.images?.length || 0) + (v.playUrl ? 1 : 0)
    return +Math.max(0.4, n * 0.4).toFixed(1)
  }
  return v.duration ? +(v.duration * 0.25).toFixed(1) : 5
}

export type SignInResult = 'ok' | 'not_found' | 'bad_password'
export type SignUpResult = 'ok' | 'bad_password' | { ok: true; authCode: string }

let pendingTotpSecret: string | null = null
let hydrating = false

/** Pull permanent cloud + metadata from server into local vault (never lose saves). */
export async function hydrateCloudFromRemote(): Promise<void> {
  const session = requireUser()
  if (!session || hydrating) return
  hydrating = true
  try {
    const remote = await loadRemoteCloudIndex(session.acc.user.id)
    if (!remote || !Object.keys(remote).length) return

    const byId = new Map(session.acc.saved.map((s) => [s.videoId, s]))
    let changed = false

    for (const [videoId, item] of Object.entries(remote)) {
      const files = item.files || {}
      const videoUrl = files.video || files['video.mp4'] || files['video.bin']
      const coverUrl = files.cover || files['cover.jpg'] || files['cover.webp'] || files['cover.png']
      const existing = byId.get(videoId)

      if (existing) {
        let next = { ...existing }
        if (videoUrl && (existing.playUrl?.startsWith('blob:') || !existing.permanentPlayUrl)) {
          next.playUrl = videoUrl
          next.downloadUrl = videoUrl
          next.permanentPlayUrl = videoUrl
          next.remoteSynced = true
          changed = true
        }
        if (coverUrl && (existing.coverUrl?.startsWith('blob:') || !existing.permanentCoverUrl)) {
          next.coverUrl = coverUrl
          next.permanentCoverUrl = coverUrl
          changed = true
        }
        byId.set(videoId, scrubBlobUrls(next))
      } else if (item.meta && typeof item.meta === 'object') {
        // Restore save that only exists on remote (localStorage wiped)
        const m = item.meta as Partial<SavedVideo>
        const restored: SavedVideo = {
          videoId,
          caption: m.caption || 'Restored from cloud',
          username: m.username || 'unknown',
          authorName: m.authorName || m.username || 'unknown',
          publishedAt: m.publishedAt || new Date().toISOString(),
          views: m.views || 0,
          duration: m.duration || 0,
          link: m.link || '',
          playUrl: videoUrl || m.playUrl,
          downloadUrl: videoUrl || m.downloadUrl || m.playUrl,
          coverUrl: coverUrl || m.coverUrl,
          images: m.images,
          mediaType: m.mediaType || 'video',
          hue: m.hue || 200,
          savedAt: m.savedAt || new Date().toISOString(),
          sourceRemoved: false,
          sizeMB: m.sizeMB || 4,
          ownerId: session.acc.user.id,
          permanentPlayUrl: videoUrl,
          permanentCoverUrl: coverUrl,
          remoteSynced: true,
        }
        byId.set(videoId, scrubBlobUrls(restored))
        changed = true
      } else if (videoUrl) {
        // Minimal restore from files only
        const restored: SavedVideo = {
          videoId,
          caption: 'Restored from cloud',
          username: 'unknown',
          authorName: 'unknown',
          publishedAt: new Date().toISOString(),
          views: 0,
          duration: 0,
          link: '',
          playUrl: videoUrl,
          downloadUrl: videoUrl,
          coverUrl,
          mediaType: 'video',
          hue: 200,
          savedAt: new Date().toISOString(),
          sourceRemoved: false,
          sizeMB: 4,
          ownerId: session.acc.user.id,
          permanentPlayUrl: videoUrl,
          permanentCoverUrl: coverUrl,
          remoteSynced: true,
        }
        byId.set(videoId, restored)
        changed = true
      }
    }

    if (changed) {
      const saved = Array.from(byId.values()).sort((a, b) => b.savedAt.localeCompare(a.savedAt))
      commit({
        ...vault,
        accounts: {
          ...vault.accounts,
          [session.key]: { user: session.acc.user, saved },
        },
      })
    }
  } catch (e) {
    console.warn('cloud hydrate failed', e)
  } finally {
    hydrating = false
  }
}

export const actions = {
  async signUpEmail(name: string, email: string, password: string): Promise<SignUpResult> {
    const normalized = email.trim().toLowerCase()
    const key = `email:${normalized}`
    if (vault.accounts[key]) {
      const acc = vault.accounts[key]
      const check = await verifyPassword(password, acc.user.password)
      if (check === 'bad') return 'bad_password'
      if (check === 'legacy') {
        const { hash, salt } = await hashPassword(password)
        vault.accounts[key] = {
          ...acc,
          user: { ...acc.user, password: packPassword(hash, salt) },
        }
      }
      commit({ ...vault, sessionUserId: key })
      void hydrateCloudFromRemote()
      return 'ok'
    }
    const authCode = generateAuthCode()
    const { hash, salt } = await hashPassword(password)
    const user: User = {
      id: crypto.randomUUID(),
      email: normalized,
      displayName: name.trim(),
      createdAt: new Date().toISOString(),
      signInMethod: 'email',
      password: packPassword(hash, salt),
      authCode,
      tiktok: null,
    }
    upsertAccount(user, [])
    return { ok: true, authCode }
  },

  async signInEmail(email: string, password: string): Promise<SignInResult> {
    const normalized = email.trim().toLowerCase()
    const key = `email:${normalized}`
    const existing = vault.accounts[key]
    if (!existing) return 'not_found'
    const check = await verifyPassword(password, existing.user.password)
    if (check === 'bad') return 'bad_password'
    if (check === 'legacy') {
      const { hash, salt } = await hashPassword(password)
      vault.accounts[key] = {
        ...existing,
        user: {
          ...existing.user,
          password: packPassword(hash, salt),
          authCode: existing.user.authCode || generateAuthCode(),
        },
      }
    } else if (!existing.user.password && password) {
      const { hash, salt } = await hashPassword(password)
      vault.accounts[key] = {
        ...existing,
        user: {
          ...existing.user,
          password: packPassword(hash, salt),
          authCode: existing.user.authCode || generateAuthCode(),
        },
      }
    }
    commit({ ...vault, sessionUserId: key })
    void hydrateCloudFromRemote()
    return 'ok'
  },

  regenerateAuthCode(): string | null {
    const session = requireUser()
    if (!session) return null
    const code = generateAuthCode()
    upsertAccount({ ...session.acc.user, authCode: code }, session.acc.saved)
    return code
  },

  beginTotpSetup(): string | null {
    const session = requireUser()
    if (!session) return null
    pendingTotpSecret = generateTotpSecret()
    return pendingTotpSecret
  },

  getPendingTotpSecret(): string | null {
    return pendingTotpSecret
  },

  async confirmTotp(code: string): Promise<boolean> {
    const session = requireUser()
    if (!session || !pendingTotpSecret) return false
    const ok = await verifyTotp(pendingTotpSecret, code)
    if (!ok) return false
    upsertAccount(
      {
        ...session.acc.user,
        totpSecret: pendingTotpSecret,
        totpEnabled: true,
      },
      session.acc.saved,
    )
    pendingTotpSecret = null
    return true
  },

  disableTotp() {
    const session = requireUser()
    if (!session) return
    pendingTotpSecret = null
    upsertAccount(
      {
        ...session.acc.user,
        totpSecret: undefined,
        totpEnabled: false,
      },
      session.acc.saved,
    )
  },

  cancelTotpSetup() {
    pendingTotpSecret = null
  },

  continueWithTikTok() {
    const p = connectedProfile()
    const user: User = {
      id: crypto.randomUUID(),
      email: null,
      displayName: p.name,
      createdAt: new Date().toISOString(),
      signInMethod: 'tiktok',
      authCode: generateAuthCode(),
      tiktok: p,
    }
    const key = accountKeyForUser(user)
    const existing = vault.accounts[key]
    upsertAccount(user, existing?.saved || [])
  },

  connectTikTok() {
    const session = requireUser()
    if (!session) return
    const user: User = { ...session.acc.user, tiktok: connectedProfile() }
    upsertAccount(user, session.acc.saved)
  },

  logout() {
    commit({ ...vault, sessionUserId: null })
  },

  save(v: TikTokVideo) {
    const session = requireUser()
    if (!session) {
      alert('Log in to save to your private Keepclip cloud.')
      location.href = '/start#signin'
      return
    }
    const { key, acc } = session
    if (acc.saved.some((s) => s.videoId === v.videoId && s.ownerId === acc.user.id)) return

    const mediaType = isLibraryPost(v) ? 'library' : 'video'
    const images = mediaType === 'library' ? [...(v.images || [])] : []

    const entry: SavedVideo = {
      ...v,
      mediaType,
      images,
      savedAt: new Date().toISOString(),
      sourceRemoved: false,
      sizeMB: estimateSizeMB({ ...v, mediaType, images }),
      ownerId: acc.user.id,
      remoteSynced: false,
    }
    commit({
      ...vault,
      accounts: {
        ...vault.accounts,
        [key]: { user: acc.user, saved: [entry, ...acc.saved] },
      },
    })

    const meta = {
      videoId: entry.videoId,
      caption: entry.caption,
      username: entry.username,
      authorName: entry.authorName,
      publishedAt: entry.publishedAt,
      views: entry.views,
      duration: entry.duration,
      link: entry.link,
      mediaType: entry.mediaType,
      hue: entry.hue,
      savedAt: entry.savedAt,
      sizeMB: entry.sizeMB,
      ownerId: entry.ownerId,
    }

    void archiveToUserCloud(
      acc.user.id,
      v.videoId,
      {
        playUrl: v.playUrl,
        downloadUrl: v.downloadUrl,
        coverUrl: v.coverUrl,
        images: v.images,
      },
      meta,
    ).then((archived) => {
      const session2 = requireUser()
      if (!session2) return
      const permanentPlay = archived.remoteUrls?.video || (archived.playUrl?.startsWith('http') ? archived.playUrl : undefined)
      const permanentCover =
        archived.remoteUrls?.cover || (archived.coverUrl?.startsWith('http') ? archived.coverUrl : undefined)
      const items = session2.acc.saved.map((s) => {
        if (s.videoId !== v.videoId) return s
        return scrubBlobUrls({
          ...s,
          playUrl: permanentPlay || s.playUrl,
          downloadUrl: permanentPlay || s.downloadUrl,
          coverUrl: permanentCover || s.coverUrl,
          images: archived.images?.length ? archived.images : s.images,
          permanentPlayUrl: permanentPlay || s.permanentPlayUrl,
          permanentCoverUrl: permanentCover || s.permanentCoverUrl,
          remoteSynced: archived.remoteSynced,
        })
      })
      commit({
        ...vault,
        accounts: {
          ...vault.accounts,
          [session2.key]: { user: session2.acc.user, saved: items },
        },
      })
    })
  },

  remove(videoId: string) {
    const session = requireUser()
    if (!session) {
      alert('Log in to manage your private cloud.')
      return
    }
    const { key, acc } = session
    const nextSaved = acc.saved.filter(
      (s) => !(s.videoId === videoId && (!s.ownerId || s.ownerId === acc.user.id)),
    )
    commit({
      ...vault,
      accounts: {
        ...vault.accounts,
        [key]: { user: acc.user, saved: nextSaved },
      },
    })
    void deleteCloudFiles(acc.user.id, videoId)
  },
}

function triggerDownload(src: string, filename: string) {
  const a = document.createElement('a')
  a.href = `/api/tiktok/download?src=${encodeURIComponent(src)}&name=${encodeURIComponent(filename)}`
  a.download = filename
  a.rel = 'noopener'
  document.body.appendChild(a)
  a.click()
  document.body.removeChild(a)
}

export function downloadVideo(v: SavedVideo, selected?: { photos?: number[]; video?: boolean }) {
  const session = requireUser()
  if (!session) {
    alert('Log in to download from your private cloud.')
    location.href = '/start#signin'
    return
  }
  if (v.ownerId && v.ownerId !== session.acc.user.id) {
    alert('You can only download from your own Keepclip cloud.')
    return
  }

  const base = slug(v.caption) || 'tiktok'
  const un = v.username || 'user'

  if (isLibraryPost(v)) {
    const photos = v.images || []
    const pickPhotos =
      selected?.photos && selected.photos.length
        ? selected.photos.filter((i) => i >= 0 && i < photos.length)
        : photos.map((_, i) => i)
    pickPhotos.forEach((i) => {
      const src = photos[i]
      if (src && !src.startsWith('blob:')) triggerDownload(src, `${base}_${un}_photo_${i + 1}.jpg`)
    })
    const wantVideo = selected ? !!selected.video : !!(v.permanentPlayUrl || v.playUrl)
    const vid = v.permanentPlayUrl || v.downloadUrl || v.playUrl
    if (wantVideo && vid && !vid.startsWith('blob:')) {
      triggerDownload(vid, `${base}_${un}_video.mp4`)
    }
    return
  }

  const src = v.permanentPlayUrl || v.downloadUrl || v.playUrl
  if (!src || src.startsWith('blob:')) {
    // Try async resolve then download
    void resolvePlayableUrl(session.acc.user.id, v.videoId, 'video', src).then((url) => {
      if (!url) {
        alert('File not in permanent cloud yet. Re-save this TikTok link once to archive it forever.')
        return
      }
      triggerDownload(url, `${base}_${un}.mp4`)
    })
    return
  }
  triggerDownload(src, `${base}_${un}.mp4`)
}

export { resolvePlayableUrl, loadRemoteCloudIndex, hydrateCloudFromRemote as hydrateCloud }
