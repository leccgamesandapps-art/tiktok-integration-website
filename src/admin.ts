import { isLibraryPost } from './fixtures'
import type { SavedVideo, User } from './lib'
import { verifyTotp } from './totp'

export const ADMIN_ID = 'keepclip-admin'
export const ADMIN_PASSWORD = 'KeepclipAdmin2026'
export const EMAIL_RECOVERY_AVAILABLE = false

const ADMIN_SESSION = 'keepclip.admin.session'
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
      const pictureCount = saved.filter((v) => isLibraryPost(v)).length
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

export function findUserByEmail(email: string): AdminUserRow | null {
  const normalized = email.trim().toLowerCase()
  return listAllUsers().find((r) => r.user.email?.toLowerCase() === normalized) || null
}

export function verifyAuthCode(
  email: string,
  authCode: string,
): 'ok' | 'not_found' | 'bad_code' | 'no_code' {
  const row = findUserByEmail(email)
  if (!row) return 'not_found'
  if (!row.user.authCode) return 'no_code'
  if (row.user.authCode.toUpperCase() !== authCode.trim().toUpperCase()) return 'bad_code'
  return 'ok'
}

/** Time-based code from Google Authenticator. */
export async function verifyTotpForEmail(
  email: string,
  code: string,
): Promise<'ok' | 'not_found' | 'bad_code' | 'not_enabled'> {
  const row = findUserByEmail(email)
  if (!row) return 'not_found'
  if (!row.user.totpEnabled || !row.user.totpSecret) return 'not_enabled'
  const ok = await verifyTotp(row.user.totpSecret, code)
  return ok ? 'ok' : 'bad_code'
}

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
    return true
  } catch {
    return false
  }
}

export function resetPasswordByEmail(email: string, newPassword: string): boolean {
  const row = findUserByEmail(email)
  if (!row) return false
  return resetPassword(row.user.id, newPassword)
}
