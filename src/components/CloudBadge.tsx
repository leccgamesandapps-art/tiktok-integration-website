import { VERSION_LABEL } from '../version'

type Props = {
  server: 1 | 2
  cloudId?: string | null
  userId?: string | null
}

export function CloudBadge({ server, cloudId, userId }: Props) {
  const isMain = server === 1
  return (
    <div className={'cloud-badge ' + (isMain ? 'cloud-main' : 'cloud-second')}>
      <div className="cloud-badge-top">
        <span className="cloud-pill">{isMain ? 'Main Cloud' : 'Second Cloud'}</span>
        <span className="cloud-server">Server {server}</span>
      </div>
      {cloudId ? (
        <p className="cloud-id mono">{cloudId}</p>
      ) : (
        <p className="cloud-id dim">Resolving cloud…</p>
      )}
      {userId ? (
        <p className="fine dim mono">
          {userId}_{isMain ? 'Cloud1' : 'Cloud2'}
        </p>
      ) : null}
      <p className="fine dim">{VERSION_LABEL}</p>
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
        <span className="cloud-switch-label">Main Cloud</span>
        <span className="fine dim">S1 · clips</span>
      </a>
      <a
        href="/yt-dashboard"
        className={'cloud-switch-btn' + (active === 2 ? ' on' : '')}
        aria-current={active === 2 ? 'page' : undefined}
      >
        <span className="cloud-switch-label">Second Cloud</span>
        <span className="fine dim">S2 · YT + chat</span>
      </a>
    </div>
  )
}
