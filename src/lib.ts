import { useEffect, useState, useSyncExternalStore } from 'react'
import { DEMO_TIKTOK_PROFILE, type TikTokProfile, type TikTokVideo } from './fixtures'

/* ---------- hash routing ---------- */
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

/* ---------- formatting ---------- */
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
    const match = url.pathname.match(/\/video\/(\d+)/)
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

/* ---------- types ---------- */
export type User = {
  id: string
  email: string | null
  displayName: string
  createdAt: string
  signInMethod: 'email' | 'tiktok'
  tiktok: TikTokProfile | null
}
export type SavedVideo = TikTokVideo & {
  savedAt: string
  sourceRemoved: boolean
  sizeMB: number
  /** Owner account id — enforces private cloud */
  ownerId: string
}

type AccountVault = {
  user: User
  saved: SavedVideo[]
}

type Vault = {
  version: 3
  /** Currently logged-in account id, or null */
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

function toPublic(vault: Vault): PublicState {
  if (!vault.sessionUserId) return { user: null, saved: [] }
  const acc = vault.accounts[vault.sessionUserId]
  if (!acc) return { user: null, saved: [] }
  // Only return videos owned by this account
  const saved = acc.saved.filter((v) => !v.ownerId || v.ownerId === acc.user.id)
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

/** Require a logged-in user for cloud mutations. */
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
        saved: nextSaved.filter((v) => !v.ownerId || v.ownerId === user.id),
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
    // Connect TikTok onto current private account — do not touch other accounts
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
    tiktok: profile,
  }
  const key = accountKeyForUser(user)
  const existing = vault.accounts[key]
  upsertAccount(user, existing?.saved || [])
}

export const actions = {
  signUpEmail(name: string, email: string) {
    const normalized = email.trim().toLowerCase()
    const key = `email:${normalized}`
    // Existing account with this email → sign in instead of wiping their cloud
    if (vault.accounts[key]) {
      commit({ ...vault, sessionUserId: key })
      return
    }
    const user: User = {
      id: crypto.randomUUID(),
      email: normalized,
      displayName: name.trim(),
      createdAt: new Date().toISOString(),
      signInMethod: 'email',
      tiktok: null,
    }
    // New private cloud — empty library only for this user
    upsertAccount(user, [])
  },

  signInEmail(email: string) {
    const normalized = email.trim().toLowerCase()
    const key = `email:${normalized}`
    const existing = vault.accounts[key]
    if (existing) {
      // Restore ONLY this user's private cloud
      commit({ ...vault, sessionUserId: key })
      return
    }
    // First time this email on this device → create private vault
    const user: User = {
      id: crypto.randomUUID(),
      email: normalized,
      displayName: normalized.split('@')[0],
      createdAt: new Date().toISOString(),
      signInMethod: 'email',
      tiktok: null,
    }
    upsertAccount(user, [])
  },

  continueWithTikTok() {
    const p = connectedProfile()
    const user: User = {
      id: crypto.randomUUID(),
      email: null,
      displayName: p.name,
      createdAt: new Date().toISOString(),
      signInMethod: 'tiktok',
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
    // End session only — never delete another user's (or this user's) cloud data
    commit({ ...vault, sessionUserId: null })
  },

  /** Save only into the logged-in user's private cloud. */
  save(v: TikTokVideo) {
    const session = requireUser()
    if (!session) {
      alert('Log in to save videos to your private Keepclip cloud.')
      location.href = '/start#signin'
      return
    }
    const { key, acc } = session
    if (acc.saved.some((s) => s.videoId === v.videoId && s.ownerId === acc.user.id)) return
    const sizeMB = v.duration ? +(v.duration * 0.25).toFixed(1) : 5
    const entry: SavedVideo = {
      ...v,
      savedAt: new Date().toISOString(),
      sourceRemoved: false,
      sizeMB,
      ownerId: acc.user.id,
    }
    const next: Vault = {
      ...vault,
      accounts: {
        ...vault.accounts,
        [key]: { user: acc.user, saved: [entry, ...acc.saved] },
      },
    }
    commit(next)
  },

  /** Delete only if this video belongs to the logged-in user. */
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
  },
}

export function downloadVideo(v: SavedVideo) {
  const session = requireUser()
  if (!session) {
    alert('Log in to download from your private cloud.')
    location.href = '/start#signin'
    return
  }
  // Block downloading another account's file if ownerId mismatches
  if (v.ownerId && v.ownerId !== session.acc.user.id) {
    alert('You can only download videos from your own Keepclip cloud.')
    return
  }
  const src = v.downloadUrl || v.playUrl
  if (!src) {
    alert('No video file is stored for this entry yet. Paste the link again and Save.')
    return
  }
  const filename = `${slug(v.caption) || 'tiktok'}_${v.username || 'video'}.mp4`
  const a = document.createElement('a')
  a.href = `/api/tiktok/download?src=${encodeURIComponent(src)}&name=${encodeURIComponent(filename)}`
  a.download = filename
  a.rel = 'noopener'
  document.body.appendChild(a)
  a.click()
  document.body.removeChild(a)
}
