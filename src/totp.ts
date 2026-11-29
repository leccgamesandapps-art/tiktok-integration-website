/** RFC 6238 TOTP (30s, 6 digits, SHA-1) — works with Google Authenticator, Authy, etc. */

const BASE32 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567'

export function generateTotpSecret(bytes = 20): string {
  const buf = new Uint8Array(bytes)
  crypto.getRandomValues(buf)
  return base32Encode(buf)
}

export function base32Encode(data: Uint8Array): string {
  let bits = 0
  let value = 0
  let output = ''
  for (let i = 0; i < data.length; i++) {
    value = (value << 8) | data[i]
    bits += 8
    while (bits >= 5) {
      output += BASE32[(value >>> (bits - 5)) & 31]
      bits -= 5
    }
  }
  if (bits > 0) output += BASE32[(value << (5 - bits)) & 31]
  return output
}

export function base32Decode(secret: string): Uint8Array {
  const cleaned = secret.replace(/=+$/, '').toUpperCase().replace(/[^A-Z2-7]/g, '')
  let bits = 0
  let value = 0
  const out: number[] = []
  for (let i = 0; i < cleaned.length; i++) {
    const idx = BASE32.indexOf(cleaned[i])
    if (idx === -1) continue
    value = (value << 5) | idx
    bits += 5
    if (bits >= 8) {
      out.push((value >>> (bits - 8)) & 255)
      bits -= 8
    }
  }
  return new Uint8Array(out)
}

function counterToBytes(counter: number): Uint8Array {
  const buf = new ArrayBuffer(8)
  const view = new DataView(buf)
  // high 32 bits 0 for practical counters
  view.setUint32(0, 0, false)
  view.setUint32(4, counter >>> 0, false)
  return new Uint8Array(buf)
}

async function hmacSha1(key: Uint8Array, message: Uint8Array): Promise<Uint8Array> {
  const cryptoKey = await crypto.subtle.importKey('raw', key, { name: 'HMAC', hash: 'SHA-1' }, false, ['sign'])
  const sig = await crypto.subtle.sign('HMAC', cryptoKey, message)
  return new Uint8Array(sig)
}

export async function totpCode(secretBase32: string, timeMs = Date.now(), step = 30): Promise<string> {
  const key = base32Decode(secretBase32)
  const counter = Math.floor(timeMs / 1000 / step)
  const hmac = await hmacSha1(key, counterToBytes(counter))
  const offset = hmac[hmac.length - 1] & 0x0f
  const bin =
    ((hmac[offset] & 0x7f) << 24) |
    ((hmac[offset + 1] & 0xff) << 16) |
    ((hmac[offset + 2] & 0xff) << 8) |
    (hmac[offset + 3] & 0xff)
  const otp = bin % 1_000_000
  return String(otp).padStart(6, '0')
}

/** Accept current window ±1 (clock skew). */
export async function verifyTotp(secretBase32: string, code: string, timeMs = Date.now()): Promise<boolean> {
  const cleaned = code.replace(/\s/g, '')
  if (!/^\d{6}$/.test(cleaned)) return false
  for (const delta of [-1, 0, 1]) {
    const t = timeMs + delta * 30_000
    if ((await totpCode(secretBase32, t)) === cleaned) return true
  }
  return false
}

export function otpauthUrl(secret: string, accountName: string, issuer = 'Keepclip'): string {
  const label = encodeURIComponent(`${issuer}:${accountName}`)
  const params = new URLSearchParams({
    secret,
    issuer,
    algorithm: 'SHA1',
    digits: '6',
    period: '30',
  })
  return `otpauth://totp/${label}?${params.toString()}`
}

/** QR image URL (no extra npm dependency). */
export function totpQrImageUrl(otpauth: string, size = 200): string {
  return `https://api.qrserver.com/v1/create-qr-code/?size=${size}x${size}&data=${encodeURIComponent(otpauth)}`
}
