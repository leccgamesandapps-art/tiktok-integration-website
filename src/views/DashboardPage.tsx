import { Component, useEffect, type ErrorInfo, type ReactNode } from 'react'
import { Logo } from '../components/Brand'
import { IconArchive, IconGear, IconHome, IconLink } from '../components/Icons'
import { applyTikTokProfile, hydrateCloudFromRemote, useHash, useStore } from '../lib'
import { HomeView } from './dash/HomeView'
import { LinkView, LinkResultView } from './dash/LinkView'
import { SavedView, SavedDetailView } from './dash/SavedView'
import { SettingsView } from './dash/SettingsView'
import { VERSION_LABEL } from '../version'

const NAV = [
  { id: 'home', label: 'Home', icon: <IconHome /> },
  { id: 'link', label: 'Link', icon: <IconLink /> },
  { id: 'saved', label: 'Saved', icon: <IconArchive /> },
  { id: 'settings', label: 'Settings', icon: <IconGear /> },
]

class DashErrorBoundary extends Component<{ children: ReactNode }, { err: string | null }> {
  state = { err: null as string | null }
  static getDerivedStateFromError(e: Error) {
    return { err: e?.message || 'Unknown error' }
  }
  componentDidCatch(e: Error, info: ErrorInfo) {
    console.error('Dashboard crash', e, info)
  }
  render() {
    if (this.state.err) {
      return (
        <div className="page dash" style={{ padding: 24, maxWidth: 480, margin: '40px auto' }}>
          <h1>Something broke on this screen</h1>
          <p className="muted mono">{this.state.err}</p>
          <p className="muted">Try Home, or hard-refresh. Your permanent cloud is still safe on the server.</p>
          <div className="actions" style={{ marginTop: 16 }}>
            <a className="btn btn-ink" href="/dashboard#home">
              Home
            </a>
            <button type="button" className="btn btn-ghost" onClick={() => location.reload()}>
              Reload
            </button>
          </div>
        </div>
      )
    }
    return this.props.children
  }
}

export function DashboardPage() {
  const { user, saved } = useStore()
  const hash = useHash() || 'home'

  useEffect(() => {
    try {
      const params = new URLSearchParams(location.search)
      const payload = params.get('tiktok')
      if (payload) {
        const json = JSON.parse(atob(payload.replace(/-/g, '+').replace(/_/g, '/')))
        applyTikTokProfile(json)
        history.replaceState(null, '', location.pathname + (location.hash || '#home'))
      }
    } catch (e) {
      console.error('Failed to apply TikTok profile', e)
    }
  }, [])

  useEffect(() => {
    if (!user) return
    void hydrateCloudFromRemote()
  }, [user?.id])

  useEffect(() => {
    if (user) return
    if (sessionStorage.getItem('kc.redirecting') === '1') return
    const t = setTimeout(() => {
      if (useStore().user) return
      if (sessionStorage.getItem('kc.redirecting') === '1') return
      sessionStorage.setItem('kc.redirecting', '1')
      setTimeout(() => {
        try {
          sessionStorage.removeItem('kc.redirecting')
        } catch {}
      }, 1500)
      location.replace('/start#signin')
    }, 400)
    return () => clearTimeout(t)
  }, [user])

  useEffect(() => {
    if (!location.hash) location.hash = 'home'
    window.scrollTo(0, 0)
  }, [hash])

  if (!user) {
    return (
      <div className="page dash" style={{ display: 'grid', placeItems: 'center', minHeight: '100vh' }}>
        <p className="muted mono">Checking account…</p>
      </div>
    )
  }

  const section = hash.split('_')[0]
  let view
  if (hash === 'link_tiktoklink' || hash.startsWith('link_')) {
    const rest = hash === 'link_tiktoklink' ? 'tiktoklink' : hash.slice(5)
    view = <LinkResultView link={rest} />
  } else if (hash.startsWith('saved_')) {
    view = <SavedDetailView hash={hash} />
  } else if (section === 'link') {
    view = <LinkView />
  } else if (section === 'saved') {
    view = <SavedView />
  } else if (section === 'settings') {
    view = <SettingsView />
  } else {
    view = <HomeView />
  }

  return (
    <div className="page dash">
      <div className="grain" aria-hidden />
      <aside className="dash-side">
        <Logo href="/" />
        <p className="side-cloud-label">Main Cloud · S1</p>
        <nav className="dash-nav">
          {NAV.map((n) => (
            <a key={n.id} href={`#${n.id}`} className={section === n.id ? 'on' : ''}>
              {n.icon}
              <span>{n.label}</span>
              {n.id === 'saved' && saved.length > 0 && <span className="count">{saved.length}</span>}
            </a>
          ))}
        </nav>
        <a className="side-cloud-link" href="/yt-dashboard">
          Open Second Cloud →
        </a>
        <div className="dash-user mono">
          {user.tiktok ? `@${user.tiktok.username}` : user.email}
        </div>
        <p className="fine dim side-ver">{VERSION_LABEL}</p>
      </aside>
      <main className="dash-main" key={hash}>
        <DashErrorBoundary key={hash}>{view}</DashErrorBoundary>
      </main>
    </div>
  )
}
