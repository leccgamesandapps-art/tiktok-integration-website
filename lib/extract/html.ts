export const MOBILE_UA =
  'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Mobile/15E148 Safari/604.1'

export function decodeHtml(s: string): string {
  if (!s) return ''
  let out = s
  out = out.split('&' + 'amp;').join('&')
  out = out.split('&' + 'quot;').join('"')
  out = out.split('&' + '#39;').join("'")
  out = out.split('&' + '#x27;').join("'")
  out = out.split('&' + 'lt;').join('<')
  out = out.split('&' + 'gt;').join('>')
  out = out.split('&' + '#064;').join('@')
  out = out.replace(/&#x([0-9a-fA-F]+);/gi, (_, h) => {
    try {
      return String.fromCodePoint(parseInt(h, 16))
    } catch {
      return ''
    }
  })
  out = out.replace(/&#(\d+);/g, (_, n) => {
    try {
      return String.fromCodePoint(parseInt(n, 10))
    } catch {
      return ''
    }
  })
  out = out.replace(/\\u0026/g, '&').replace(/\\\//g, '/').replace(/\\u002F/gi, '/')
  if (out.includes('&' + 'quot;') || out.includes('&' + 'amp;')) {
    out = out.split('&' + 'amp;').join('&')
    out = out.split('&' + 'quot;').join('"')
  }
  return out
}

export function meta(html: string, prop: string): string | null {
  const re1 = new RegExp(
    '<meta[^>]+property=["\']' + prop + '["\'][^>]+content=["\']([^"\']+)["\']',
    'i',
  )
  const re2 = new RegExp(
    '<meta[^>]+content=["\']([^"\']+)["\'][^>]+property=["\']' + prop + '["\']',
    'i',
  )
  const m = html.match(re1) || html.match(re2)
  return m ? decodeHtml(m[1]) : null
}

export async function fetchHtml(url: string): Promise<{ finalUrl: string; html: string; status: number }> {
  const res = await fetch(url, {
    headers: {
      'User-Agent': MOBILE_UA,
      Accept: 'text/html,application/xhtml+xml',
      'Accept-Language': 'en-US,en;q=0.9',
    },
    redirect: 'follow',
  })
  const html = await res.text()
  return { finalUrl: res.url || url, html, status: res.status }
}

export function isPostImageUrl(u: string): boolean {
  if (!/^https?:\/\//i.test(u)) return false
  if (/s150x150|s240x240|s320x320|favicon|sprite|rsrc\.php|profile_pic/i.test(u)) return false
  if (/\/v\/t51\.\d+-19\//i.test(u)) return false
  if (/\/v\/t51\.2885-19\//i.test(u)) return false
  return /cdninstagram|scontent|fbcdn|cdn\.threads/i.test(u)
}

export function cacheKey(u: string): string {
  const m = u.match(/ig_cache_key=([^&]+)/)
  if (m) return m[1]
  return u.split('?')[0]
}

export function collectPostImages(html: string): string[] {
  const candidates: string[] = []
  const push = (raw: string | null | undefined) => {
    if (!raw) return
    const u = decodeHtml(raw).split('&' + 'amp;').join('&')
    if (!isPostImageUrl(u)) return
    candidates.push(u)
  }

  for (const block of html.matchAll(/"edge_sidecar_to_children"[\s\S]{0,50000}/g)) {
    for (const m of block[0].matchAll(/"display_url"\s*:\s*"(https:[^"\\]+(?:\\u0026[^"\\]*)*)"/g)) {
      push(m[1])
    }
  }
  for (const block of html.matchAll(/"carousel_media"[\s\S]{0,80000}/g)) {
    for (const m of block[0].matchAll(/"display_url"\s*:\s*"(https:[^"\\]+(?:\\u0026[^"\\]*)*)"/g)) {
      push(m[1])
    }
  }
  for (const m of html.matchAll(/<img[^>]+src=["'](https:\/\/scontent[^"']+)["']/gi)) {
    if (/\/v\/t51\.[\d.]+-15\//i.test(m[1])) push(m[1])
  }
  for (const m of html.matchAll(/"display_url"\s*:\s*"(https:[^"\\]+(?:\\u0026[^"\\]*)*)"/g)) {
    push(m[1])
  }
  if (candidates.length === 0) {
    push(meta(html, 'og:image'))
    push(meta(html, 'og:image:secure_url'))
  }

  const ranked = [...candidates].sort((a, b) => {
    const score = (u: string) =>
      /e35_tt6|e35_(?!p)|s1080|p1080/i.test(u) ? 0 : /s640|s480|p240|s240/i.test(u) ? 2 : 1
    return score(a) - score(b)
  })
  const unique: string[] = []
  const seen = new Set<string>()
  for (const u of ranked) {
    const k = cacheKey(u)
    if (seen.has(k)) continue
    seen.add(k)
    unique.push(u)
  }
  return unique.slice(0, 20)
}

export function collectVideoUrl(html: string): string | null {
  const v = meta(html, 'og:video') || meta(html, 'og:video:secure_url')
  if (v) return v
  const m = html.match(/"video_versions"[\s\S]{0,300}?"url"\s*:\s*"(https:[^"\\]+)/)
  if (m) return decodeHtml(m[1])
  const m2 = html.match(/"video_url"\s*:\s*"(https:[^"\\]+(?:\\u0026[^"\\]*)*)"/)
  if (m2) return decodeHtml(m2[1])
  return null
}
