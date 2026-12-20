/** After login / when already logged in on /start — go where the user intended. */
export function consumeNextPath(fallback = '/dashboard#home'): string {
  try {
    const n = sessionStorage.getItem('kc_next')
    if (n && n.startsWith('/') && !n.startsWith('//') && !n.includes('://')) {
      sessionStorage.removeItem('kc_next')
      return n
    }
  } catch {
    /* ignore */
  }
  return fallback
}

export function setNextPath(path: string) {
  try {
    if (path.startsWith('/') && !path.startsWith('//')) {
      sessionStorage.setItem('kc_next', path)
    }
  } catch {
    /* ignore */
  }
}

/** Touch vault so Cloud 2 page can read the same account. */
export function touchCloudHandshake() {
  try {
    sessionStorage.setItem('kc_cloud2_ok', '1')
    sessionStorage.setItem('kc_next', '/yt-dashboard')
  } catch {
    /* ignore */
  }
}
