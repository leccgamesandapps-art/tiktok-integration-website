/** Client-side password hashing (SHA-256 + salt). Better than plaintext; real servers still preferred later. */
export async function hashPassword(
  password: string,
  salt?: string,
): Promise<{ hash: string; salt: string }> {
  const s =
    salt ||
    Array.from(crypto.getRandomValues(new Uint8Array(16)))
      .map((b) => b.toString(16).padStart(2, '0'))
      .join('')
  const data = new TextEncoder().encode(`${s}:${password}`)
  const dig = await crypto.subtle.digest('SHA-256', data)
  const hash = Array.from(new Uint8Array(dig))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('')
  return { hash, salt: s }
}

export async function verifyPassword(
  password: string,
  stored: string | undefined,
): Promise<'ok' | 'bad' | 'legacy'> {
  if (!stored) return 'bad'
  if (stored.includes('$') && stored.length > 40) {
    const [salt, hash] = stored.split('$')
    const { hash: next } = await hashPassword(password, salt)
    return next === hash ? 'ok' : 'bad'
  }
  if (stored === password) return 'legacy'
  return 'bad'
}

export function packPassword(hash: string, salt: string) {
  return `${salt}$${hash}`
}
