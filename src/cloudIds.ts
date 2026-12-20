/** Dual-cloud identity helpers (Main Cloud S1 / Second Cloud S2). */

export type CloudUser = {
  userId: string
  email?: string | null
  displayName?: string | null
  cloudId_s1?: string
  cloudId_s2?: string
  createdAt?: string
}

export async function ensureCloudIdentity(opts: {
  userId: string
  displayName?: string | null
  email?: string | null
}): Promise<CloudUser | null> {
  const userId = String(opts.userId || '').trim()
  if (!userId) return null
  try {
    const res = await fetch('/api/cloud/get?action=ensure', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        userId,
        displayName: opts.displayName || null,
        email: opts.email || null,
      }),
    })
    const j = await res.json()
    if (j?.ok && j.user) return j.user as CloudUser
  } catch {
    /* offline fallback below */
  }
  const tail = userId.replace(/[^a-zA-Z0-9]/g, '').slice(-6) || 'local'
  return {
    userId,
    displayName: opts.displayName || null,
    email: opts.email || null,
    cloudId_s1: 'kc1_local_' + tail,
    cloudId_s2: 'kc2_local_' + tail,
  }
}

/** Path-style labels for admin / debug */
export function cloudPathLabel(userId: string, which: 1 | 2) {
  return which === 1 ? `${userId}_Cloud1` : `${userId}_Cloud2`
}
