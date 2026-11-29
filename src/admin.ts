import { isImagePost } from './fixtures'
import type { SavedVideo, User } from './lib'

/** Default admin lock (change later if you want). */
export const ADMIN_ID = 'keepclip-admin'
export const ADMIN_PASSWORD = 'KeepclipAdmin2026'

const ADMIN_SESSION = 'keepclip.admin.session'
const RECOVERY_KEY = 'keepclip.recovery.v1'
const VAULT_KEY = 'keepclip.cloud.v3'

export type AdminUserRow = {
  key: string
  user: User
  saved: SavedVideo[]
  videoCount: number
  pictureCount: number
  totalCount: number
}

export function isAdminUnlocked(): boolean {
  try {
    return sessionStorage.getItem(ADMIN_SESSION) === '1'
  } catch {
    return false
  }
}

export function unlockAdmin(id: string, password: string): boolean {
  if (id.trim() === ADMIN_ID && password === ADMIN_PASSWORD) {
    sessionStorage.setItem(ADMIN_SESSION, '1')
    return true
  }
  return false
}

export function lockAdmin() {
  sessionStorage.removeItem(ADMIN_SESSION)
}

/** Read all accounts from this device vault (admin view). */
export function listAllUsers(): AdminUserRow[] {
  try {
    const raw = localStorage.getItem(VAULT_KEY)
    if (!raw) return []
    const vault = JSON.parse(raw) as {
      accounts?: Record<string, { user: User; saved: SavedVideo[] }>
    }
    if (!vault?.accounts) return []
    return Object.entries(vault.accounts).map(([key, acc]) => {
      const saved = Array.isArray(acc.saved) ? acc.saved : []
      const pictureCount = saved.filter((v) => isImagePost(v)).length
      const videoCount = saved.length - pictureCount
      return {
        key,
        user: acc.user,
        saved,
        videoCount,
        pictureCount,
        totalCount: saved.length,
      }
    })
  } catch {
    return []
  }
}

export function getUserById(userId: string): AdminUserRow | null {
  return listAllUsers().find((r) => r.user.id === userId || r.key === userId) || null
}

export type RecoveryRecord = {
  email: string
  userId: string
  code: string
  expiresAt: number
  createdAt: number
}

function loadRecoveries(): RecoveryRecord[] {
  try {
    const raw = localStorage.getItem(RECOVERY_KEY)
    if (!raw) return []
    const arr = JSON.parse(raw)
    return Array.isArray(arr) ? arr : []
  } catch {
    return []
  }
}

function saveRecoveries(list: RecoveryRecord[]) {
  localStorage.setItem(RECOVERY_KEY, JSON.stringify(list))
}

function randomCode(): string {
  const n = Math.floor(100000 + Math.random() * 900000)
  return String(n)
}

/** Start recovery for email. Returns record or null if no account. Code valid 30 minutes. */
export function startRecovery(email: string): RecoveryRecord | null {
  const normalized = email.trim().toLowerCase()
  const row = listAllUsers().find((r) => r.user.email?.toLowerCase() === normalized)
  if (!row) return null

  const rec: RecoveryRecord = {
    email: normalized,
    userId: row.user.id,
    code: randomCode(),
    createdAt: Date.now(),
    expiresAt: Date.now() + 30 * 60 * 1000,
  }
  const others = loadRecoveries().filter((r) => r.email !== normalized)
  saveRecoveries([...others, rec])

  // Mark recovery date on account for admin
  try {
    const raw = localStorage.getItem(VAULT_KEY)
    if (raw) {
      const vault = JSON.parse(raw)
      const key = Object.keys(vault.accounts || {}).find(
        (k) => vault.accounts[k]?.user?.id === row.user.id,
      )
      if (key && vault.accounts[key]) {
        vault.accounts[key].user = {
          ...vault.accounts[key].user,
          lastRecoveryAt: new Date().toISOString(),
        }
        localStorage.setItem(VAULT_KEY, JSON.stringify(vault))
      }
    }
  } catch {
    // ignore
  }

  return rec
}

export function getRecoveryForUser(userId: string): RecoveryRecord | null {
  const list = loadRecoveries().filter((r) => r.userId === userId)
  if (!list.length) return null
  return list[list.length - 1]
}

export function isRecoveryExpired(rec: RecoveryRecord): boolean {
  return Date.now() > rec.expiresAt
}

export function verifyRecoveryCode(userId: string, code: string): 'ok' | 'timeout' | 'bad' | 'missing' {
  const rec = getRecoveryForUser(userId)
  if (!rec) return 'missing'
  if (isRecoveryExpired(rec)) return 'timeout'
  if (rec.code.trim() !== code.trim()) return 'bad'
  return 'ok'
}

/** Reset password after successful code verify. */
export function resetPassword(userId: string, newPassword: string): boolean {
  try {
    const raw = localStorage.getItem(VAULT_KEY)
    if (!raw) return false
    const vault = JSON.parse(raw)
    const key = Object.keys(vault.accounts || {}).find((k) => vault.accounts[k]?.user?.id === userId)
    if (!key) return false
    vault.accounts[key].user = {
      ...vault.accounts[key].user,
      password: newPassword,
      lastRecoveryAt: new Date().toISOString(),
    }
    localStorage.setItem(VAULT_KEY, JSON.stringify(vault))
    // clear recovery codes for this user
    saveRecoveries(loadRecoveries().filter((r) => r.userId !== userId))
    return true
  } catch {
    return false
  }
}
