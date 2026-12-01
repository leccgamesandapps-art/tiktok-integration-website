import { useEffect, useState, useSyncExternalStore } from 'react'
import { DEMO_TIKTOK_PROFILE, isLibraryPost, type TikTokProfile, type TikTokVideo } from './fixtures'
import { generateTotpSecret, verifyTotp } from './totp'
import { hashPassword, packPassword, verifyPassword } from './crypto'
import {
  archiveToUserCloud,
  deleteCloudFiles,
  getCloudObjectUrl,
  loadRemoteCloudIndex,
  resolvePlayableUrl,
} from './mediaStore'

export type { TikTokProfile, TikTokVideo }
export { isLibraryPost }

const USERS_KEY = 'keepclip.users.v1'
const SESSION_KEY = 'keepclip.session.v1'
const SAVED_KEY = (uid: string) => `keepclip.saved.${uid}.v1`

export type SignInMethod = 'email' | 'tiktok' | 'demo'

export type KeepclipUser = {
  id: string
  email?: string
  displayName: string
  password?: string
  authCode?: string
  totpSecret?: string
  totpEnabled?: boolean
  signInMethod: SignInMethod
  tiktok?: TikTokProfile
  createdAt: string
  lastRecoveryAt?: string
}

export type SavedItem = {
  videoId: string
  caption?: string
  username?: string
  publishedAt?: string
  savedAt: string
  mediaType?: 'video' | 'library'
  playUrl?: string
  downloadUrl?: string
  coverUrl?: string
  images?: string[]
  remoteUrls?: Record<string, string>
  tiktokUrl?: string
  ownerId: string
}

function uid() {
  return `u_${Math.random().toString(36).slice(2, 10)}${Date.now().toString(36)}`
}

function readUsers(): KeepclipUser[] {
  try {
    return JSON.parse(localStorage.getItem(USERS_KEY) || '[]') as KeepclipUser[]
  } catch {
    return []
  }
}

function writeUsers(users: KeepclipUser[]) {
  localStorage.setItem(USERS_KEY, JSON.stringify(users))
}

function notify() {
  window.dispatchEvent(new Event('keepclip-storage'))
}

export function listUsers(): KeepclipUser[] {
  return readUsers()
}

export function getUser(id: string): KeepclipUser | undefined {
  return readUsers().find((u) => u.id === id)
}

export function findUserByEmail(email: string): KeepclipUser | undefined {
  const e = email.trim().toLowerCase()
  return readUsers().find((u) => (u.email || '').toLowerCase() === e)
}

export function upsertUser(user: KeepclipUser) {
  const users = readUsers()
  const i = users.findIndex((u) => u.id === user.id)
  if (i >= 0) users[i] = user
  else users.push(user)
  writeUsers(users)
  notify()
}

export function createEmailUser(opts: {
  email: string
  displayName: string
  password: string
}): KeepclipUser {
  const email = opts.email.trim().toLowerCase()
  if (findUserByEmail(email)) throw new Error('Email already registered')
  const user: KeepclipUser = {
    id: uid(),
    email,
    displayName: opts.displayName.trim() || email.split('@')[0],
    password: packPassword(hashPassword(opts.password)),
    authCode: Math.random().toString(36).slice(2, 10).toUpperCase(),
    signInMethod: 'email',
    createdAt: new Date().toISOString(),
  }
  upsertUser(user)
  return user
}

export function createTikTokUser(profile: TikTokProfile): KeepclipUser {
  const existing = readUsers().find((u) => u.tiktok?.openId === profile.openId)
  if (existing) {
    existing.tiktok = profile
    existing.displayName = profile.displayName || existing.displayName
    existing.signInMethod = 'tiktok'
    upsertUser(existing)
    return existing
  }
  const user: KeepclipUser = {
    id: uid(),
    displayName: profile.displayName || 'TikTok user',
    authCode: Math.random().toString(36).slice(2, 10).toUpperCase(),
    signInMethod: 'tiktok',
    tiktok: profile,
    createdAt: new Date().toISOString(),
  }
  upsertUser(user)
  return user
}

export function connectTikTokToUser(userId: string, profile: TikTokProfile) {
  const user = getUser(userId)
  if (!user) throw new Error('User not found')
  user.tiktok = profile
  if (!user.displayName) user.displayName = profile.displayName
  upsertUser(user)
  return user
}

export function verifyUserPassword(user: KeepclipUser, password: string): boolean {
  if (!user.password) return false
  return verifyPassword(password, user.password)
}

export function setSession(userId: string) {
  localStorage.setItem(SESSION_KEY, userId)
  notify()
}

export function clearSession() {
  localStorage.removeItem(SESSION_KEY)
  notify()
}

export function getSessionUserId(): string | null {
  return localStorage.getItem(SESSION_KEY)
}

export function getSessionUser(): KeepclipUser | null {
  const id = getSessionUserId()
  if (!id) return null
  return getUser(id) || null
}

export function useSessionUser(): KeepclipUser | null {
  return useSyncExternalStore(
    (cb) => {
      window.addEventListener('storage', cb)
      window.addEventListener('keepclip-storage', cb)
      return () => {
        window.removeEventListener('storage', cb)
        window.removeEventListener('keepclip-storage', cb)
      }
    },
    () => getSessionUser(),
    () => null,
  )
}

export function useHash(): string {
  const [hash, setHash] = useState(() => location.hash.replace(/^#/, ''))
  useEffect(() => {
    const onHash = () => setHash(location.hash.replace(/^#/, ''))
    window.addEventListener('hashchange', onHash)
    return () => window.removeEventListener('hashchange', onHash)
  }, [])
  return hash
}

export function readSaved(ownerId: string): SavedItem[] {
  try {
    return JSON.parse(localStorage.getItem(SAVED_KEY(ownerId)) || '[]') as SavedItem[]
  } catch {
    return []
  }
}

export function writeSaved(ownerId: string, items: SavedItem[]) {
  localStorage.setItem(SAVED_KEY(ownerId), JSON.stringify(items))
  notify()
}

export function listSaved(ownerId: string): SavedItem[] {
  return readSaved(ownerId).sort((a, b) => (b.savedAt || '').localeCompare(a.savedAt || ''))
}

export function getSaved(ownerId: string, videoId: string): SavedItem | undefined {
  return readSaved(ownerId).find((v) => v.videoId === videoId)
}

export async function saveVideoFromResolved(
  ownerId: string,
  video: TikTokVideo & { tiktokUrl?: string },
): Promise<SavedItem> {
  const existing = getSaved(ownerId, video.videoId)
  if (existing) return existing

  const item: SavedItem = {
    videoId: video.videoId,
    caption: video.caption,
    username: video.username,
    publishedAt: video.publishedAt,
    savedAt: new Date().toISOString(),
    mediaType: isLibraryPost(video) ? 'library' : 'video',
    playUrl: video.playUrl,
    downloadUrl: video.downloadUrl || video.playUrl,
    coverUrl: video.coverUrl,
    images: video.images,
    tiktokUrl: video.tiktokUrl,
    ownerId,
  }
  const all = readSaved(ownerId)
  all.unshift(item)
  writeSaved(ownerId, all)

  try {
    const archived = await archiveToUserCloud(ownerId, video.videoId, {
      playUrl: video.playUrl,
      downloadUrl: video.downloadUrl,
      coverUrl: video.coverUrl,
      images: video.images,
    })
    const updated: SavedItem = {
      ...item,
      playUrl: archived.playUrl || item.playUrl,
      downloadUrl: archived.downloadUrl || item.downloadUrl,
      coverUrl: archived.coverUrl || item.coverUrl,
      images: archived.images || item.images,
      remoteUrls: archived.remoteUrls,
    }
    const next = readSaved(ownerId).map((s) => (s.videoId === video.videoId ? updated : s))
    writeSaved(ownerId, next)
    return updated
  } catch {
    return item
  }
}

export async function removeSaved(
  ownerId: string,
  videoId: string,
  opts?: { downloadFirst?: boolean },
): Promise<void> {
  const item = getSaved(ownerId, videoId)
  if (opts?.downloadFirst && item) {
    try {
      const url =
        (await resolvePlayableUrl(ownerId, videoId, 'video', item.downloadUrl || item.playUrl)) ||
        item.downloadUrl ||
        item.playUrl
      if (url) {
        const a = document.createElement('a')
        a.href = url
        a.download = `keepclip-${videoId}.mp4`
        a.click()
      }
    } catch {
      /* ignore */
    }
  }
  writeSaved(
    ownerId,
    readSaved(ownerId).filter((s) => s.videoId !== videoId),
  )
  await deleteCloudFiles(ownerId, videoId)
}

export async function ensureCloudHydrated(ownerId: string) {
  try {
    const remote = await loadRemoteCloudIndex(ownerId)
    const local = readSaved(ownerId)
    let changed = false
    for (const [videoId, files] of Object.entries(remote)) {
      const existing = local.find((s) => s.videoId === videoId)
      if (!existing) continue
      const videoUrl =
        files['video.mp4'] ||
        files['video.bin'] ||
        Object.entries(files).find(([k]) => k.startsWith('video.'))?.[1]
      const coverUrl =
        files['cover.jpg'] ||
        files['cover.webp'] ||
        files['cover.png'] ||
        Object.entries(files).find(([k]) => k.startsWith('cover.'))?.[1]
      if (videoUrl && existing.playUrl !== videoUrl) {
        existing.playUrl = videoUrl
        existing.downloadUrl = videoUrl
        existing.remoteUrls = { ...(existing.remoteUrls || {}), ...files }
        changed = true
      }
      if (coverUrl && existing.coverUrl !== coverUrl) {
        existing.coverUrl = coverUrl
        changed = true
      }
    }
    if (changed) writeSaved(ownerId, local)
  } catch {
    /* ignore */
  }
}

export function fmtDate(iso?: string) {
  if (!iso) return '—'
  try {
    return new Date(iso).toLocaleDateString()
  } catch {
    return iso
  }
}

export function fmtDateTime(iso?: string) {
  if (!iso) return '—'
  try {
    return new Date(iso).toLocaleString()
  } catch {
    return iso
  }
}

export function fmtDuration(sec: number) {
  if (!sec || sec < 0 || !Number.isFinite(sec)) return '0:00'
  const m = Math.floor(sec / 60)
  const s = Math.floor(sec % 60)
  return `${m}:${s.toString().padStart(2, '0')}`
}

export function enableTotp(userId: string): { secret: string; otpauth: string } {
  const user = getUser(userId)
  if (!user) throw new Error('User not found')
  const secret = generateTotpSecret()
  user.totpSecret = secret
  user.totpEnabled = false
  upsertUser(user)
  const label = encodeURIComponent(user.email || user.displayName)
  const otpauth = `otpauth://totp/Keepclip:${label}?secret=${secret}&issuer=Keepclip`
  return { secret, otpauth }
}

export function confirmTotp(userId: string, code: string): boolean {
  const user = getUser(userId)
  if (!user?.totpSecret) return false
  if (!verifyTotp(user.totpSecret, code)) return false
  user.totpEnabled = true
  upsertUser(user)
  return true
}

export function disableTotp(userId: string) {
  const user = getUser(userId)
  if (!user) return
  user.totpEnabled = false
  user.totpSecret = undefined
  upsertUser(user)
}

export function verifyTotpForUser(user: KeepclipUser, code: string): boolean {
  if (!user.totpEnabled || !user.totpSecret) return true
  return verifyTotp(user.totpSecret, code)
}

export function markRecovered(userId: string) {
  const user = getUser(userId)
  if (!user) return
  user.lastRecoveryAt = new Date().toISOString()
  upsertUser(user)
}

export function recoverWithAuthCode(email: string, code: string): KeepclipUser | null {
  const user = findUserByEmail(email)
  if (!user) return null
  if (!user.authCode || user.authCode.toUpperCase() !== code.trim().toUpperCase()) return null
  markRecovered(user.id)
  setSession(user.id)
  return user
}

export function seedDemoUser(): KeepclipUser {
  const existing = readUsers().find((u) => u.signInMethod === 'demo')
  if (existing) return existing
  const user: KeepclipUser = {
    id: uid(),
    email: 'demo@keepclip.app',
    displayName: 'Demo',
    password: packPassword(hashPassword('demo')),
    authCode: 'DEMOCODE',
    signInMethod: 'demo',
    tiktok: DEMO_TIKTOK_PROFILE,
    createdAt: new Date().toISOString(),
  }
  upsertUser(user)
  return user
}

export { getCloudObjectUrl, resolvePlayableUrl, loadRemoteCloudIndex } from './mediaStore'
