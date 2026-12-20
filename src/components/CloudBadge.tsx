import { touchCloudHandshake } from '../sessionNext'

type Props = {
  server: 1 | 2
  /** Display name only — never show raw Keepclip ID or random cloud codes */
  accountName?: string | null
}

export function CloudBadge({ server, accountName }: Props) {
  const isMain = server === 1
  const name = (accountName || 'You').trim() || 'You'
  return (
    <div className={'cloud-badge ' + (isMain ? 'cloud-main' : 'cloud-second')}>
      <div className="cloud-badge-top">
        <span className="cloud-pill">{isMain ? 'Cloud 1' : 'Cloud 2'}</span>
        <span className="cloud-server">{isMain ? 'Main · clips' : 'Second · YT & chat'}</span>
      </div>
      <p className="cloud-id">
        {name} · Cloud {server}
      </p>
      <p className="fine dim">
        {isMain
          ? 'TikTok, Instagram & Threads — private to your account'
          : 'YouTube & friends — private to your account'}
      </p>
    </div>
  )
}

export function CloudSwitchNav({ active }: { active: 1 | 2 }) {
  return (
    <div className="cloud-switch" role="navigation" aria-label="Switch cloud">
      <a
        href="/dashboard#home"
        className={'cloud-switch-btn' + (active === 1 ? ' on' : '')}
        aria-current={active === 1 ? 'page' : undefined}
      >
        <span className="cloud-switch-label">Cloud 1</span>
        <span className="fine dim">Main · clips</span>
      </a>
      <a
        href="/yt-dashboard"
        className={'cloud-switch-btn' + (active === 2 ? ' on' : '')}
        aria-current={active === 2 ? 'page' : undefined}
        onClick={() => touchCloudHandshake()}
      >
        <span className="cloud-switch-label">Cloud 2</span>
        <span className="fine dim">Second · YT + chat</span>
      </a>
    </div>
  )
}
