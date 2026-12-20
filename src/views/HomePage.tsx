import { Logo } from '../components/Brand'
import { IconArrow, IconNote, IconLink, IconArchive, IconDownload, IconLock } from '../components/Icons'
import { useStore } from '../lib'
import { VERSION_LABEL } from '../version'

const PLATFORMS = [
  { name: 'TikTok', cloud: 'Main Cloud', hint: 'Videos & multi-clip posts' },
  { name: 'Instagram', cloud: 'Main Cloud', hint: 'Reels, images, carousels' },
  { name: 'Threads', cloud: 'Main Cloud', hint: 'Images, video, mixed posts' },
  { name: 'YouTube', cloud: 'Second Cloud', hint: 'Links & Your2Code share' },
]

const STEPS = [
  {
    n: '01',
    icon: <IconNote size={22} />,
    title: 'Create a Keepclip account',
    body: 'Sign up with email. One account owns Main Cloud (clips) and Second Cloud (YouTube & chat).',
    where: '/start#signup',
  },
  {
    n: '02',
    icon: <IconLink size={22} />,
    title: 'Paste a public post link',
    body: 'In the dashboard Link tab, paste TikTok, Instagram, or Threads. Preview caption and media before you save.',
    where: '/dashboard#link',
  },
  {
    n: '03',
    icon: <IconArchive size={22} />,
    title: 'Save into your private cloud',
    body: 'Media is stored in your Main Cloud library — ordered, labeled, and available even if the original post disappears.',
    where: '/dashboard#saved',
  },
  {
    n: '04',
    icon: <IconDownload size={22} />,
    title: 'Replay, share, or download',
    body: 'Open Saved anytime. Share with a permanent YourCode to Discord, or download your copy.',
    where: '/dashboard#saved',
  },
]

const FIELDS = [
  { label: 'Media', text: 'Video and/or images from the post, kept in order' },
  { label: 'Caption', text: 'As the creator wrote it' },
  { label: 'Creator', text: '@username and display name when available' },
  { label: 'Published', text: 'Original post date when the platform provides it' },
  { label: 'Saved on', text: 'The moment you archived it on Keepclip' },
  { label: 'Status', text: 'Flags if the source link later becomes unavailable' },
]

export function HomePage() {
  const { user } = useStore()
  const dash = user ? '/dashboard#home' : '/start#signup'

  return (
    <div className="page home official">
      <div className="grain" aria-hidden />
      <header className="topbar official-top">
        <Logo />
        <nav className="topnav">
          <a href="#platforms">Platforms</a>
          <a href="#how">How it works</a>
          <a href="#record">What gets saved</a>
          {user ? (
            <a className="btn btn-ink" href="/dashboard#home">
              Open dashboard <IconArrow size={16} />
            </a>
          ) : (
            <>
              <a href="/start#signin">Log in</a>
              <a className="btn btn-ink" href="/start#signup">
                Get started
              </a>
            </>
          )}
        </nav>
      </header>

      <section className="hero official-hero">
        <p className="kicker">Private archive · Main Cloud &amp; Second Cloud</p>
        <h1>
          Keep the clips
          <br />
          <em className="accent">you’d hate to lose.</em>
        </h1>
        <p className="hero-lead">
          Keepclip saves public posts from <strong>TikTok</strong>, <strong>Instagram</strong>, and{' '}
          <strong>Threads</strong> into your Main Cloud — caption, creator, and media intact. YouTube lives on
          Second Cloud, with Discord share codes when you need them.
        </p>
        <div className="hero-actions">
          <a className="btn btn-accent btn-lg" href={dash}>
            {user ? 'Open dashboard' : 'Create free account'} <IconArrow size={18} />
          </a>
          <a className="btn btn-ghost btn-lg" href="/yt-dashboard">
            Second Cloud
          </a>
        </div>
        <p className="fine dim">{VERSION_LABEL}</p>

        <div className="hero-stage" aria-hidden>
          <div className="hero-card hero-card-a">
            <span className="hero-chip">Main Cloud</span>
            <strong>Clips library</strong>
            <span className="fine dim">TikTok · Instagram · Threads</span>
          </div>
          <div className="hero-card hero-card-b">
            <span className="hero-chip chip-s2">Second Cloud</span>
            <strong>YouTube &amp; friends</strong>
            <span className="fine dim">Your2Code · chat</span>
          </div>
        </div>
      </section>

      <section id="platforms" className="section platforms-sec">
        <p className="kicker">Platforms</p>
        <h2>One account. Two clouds. Four sources.</h2>
        <div className="platform-grid">
          {PLATFORMS.map((p) => (
            <article key={p.name} className="platform-card">
              <h3>{p.name}</h3>
              <p className="platform-cloud">{p.cloud}</p>
              <p className="fine">{p.hint}</p>
            </article>
          ))}
        </div>
      </section>

      <section id="how" className="section how-sec">
        <p className="kicker">How it works</p>
        <h2>Four steps, one library that’s yours.</h2>
        <ol className="steps-grid">
          {STEPS.map((s) => (
            <li key={s.n} className="step-card">
              <div className="step-top">
                <span className="step-n mono">{s.n}</span>
                <span className="step-icon">{s.icon}</span>
              </div>
              <h3>{s.title}</h3>
              <p className="muted">{s.body}</p>
              <a className="textlink fine" href={s.where}>
                {s.where}
              </a>
            </li>
          ))}
        </ol>
      </section>

      <section id="record" className="section record-sec">
        <p className="kicker">What gets saved</p>
        <h2>Every clip is filed like a library card.</h2>
        <p className="section-lead muted">
          We store the media plus the facts you’ll want later. Nothing is public by default — your library is tied
          to your Keepclip account and permanent cloud storage.
        </p>
        <div className="field-list">
          {FIELDS.map((f) => (
            <div key={f.label} className="field-row">
              <strong>{f.label}</strong>
              <span className="muted">{f.text}</span>
            </div>
          ))}
        </div>
        <p className="lock-note fine">
          <IconLock size={16} /> One account, private clouds. Logging out keeps cloud files for the next login.
        </p>
      </section>

      <footer className="home-foot">
        <Logo />
        <div className="foot-links">
          <a href="/docs">Docs</a>
          <a href="/safety">Safety</a>
          <a href="/discord">Discord</a>
          <a href="/start#signin">Log in</a>
        </div>
        <p className="fine dim">{VERSION_LABEL}</p>
      </footer>
    </div>
  )
}
