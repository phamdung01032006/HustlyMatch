// Facebook contact — an optional field on the Hustlyspace profile.
// Rules: never shown before a mutual match; after it, each side's link is
// visible to the other only once that side has chosen to share it.
import { ArrowUpRight, Copy, Lock } from 'lucide-react'
import { cx } from './ui.jsx'

/* A plain "f" mark (lucide ships no brand icons). */
export const FbMark = ({ className }) => (
  <svg className={cx('fbmark', className)} viewBox="0 0 24 24" aria-hidden>
    <rect x="1.5" y="1.5" width="21" height="21" rx="6" />
    <path d="M13.4 20v-6.6h2.3l.4-2.7h-2.7V9c0-.8.3-1.4 1.4-1.4h1.4V5.2c-.3 0-1.1-.1-2-.1-2 0-3.4 1.2-3.4 3.5v2.1H8.5v2.7h2.3V20z" />
  </svg>
)

/** The person who answers for a profile: a team's leader, or the person themself. */
export function contactOf(id, world) {
  const team = world.teams[id]
  return team ? world.people[team.leader] : world.people[id]
}

/** Display form of a link: facebook.com/handle */
export const fbShort = (url) => url.replace(/^https?:\/\/(www\.)?/, '').replace(/\/$/, '')

/**
 * Facebook access for one side of a match.
 * `realPair` = both sides are demo personas, so the other side's consent is real;
 * otherwise the other side is a fictional profile and its consent is simulated.
 */
export function fbAccess(m, viewerIsLeader, world, realPair) {
  const meSide = viewerIsLeader ? 'team' : 'user'
  const otherSide = viewerIsLeader ? 'user' : 'team'
  const me = contactOf(viewerIsLeader ? m.teamId : m.userId, world)
  const other = contactOf(viewerIsLeader ? m.userId : m.teamId, world)
  const share = m.share || {}
  const otherShared = realPair ? !!share[otherSide] : true
  return {
    meSide,
    me: { person: me, url: me?.facebook || null, shared: !!share[meSide] },
    other: {
      person: other,
      url: other?.facebook || null,
      status: !other?.facebook ? 'none' : otherShared ? 'shared' : 'waiting',
      simulated: !realPair,
    },
  }
}

/** Open-link button + copy, used where the other side has shared. */
export function FbLink({ url, label, onCopy }) {
  return (
    <span className="fblink">
      <a className="fblink__open" href={url} target="_blank" rel="noopener noreferrer">
        <FbMark /><span><b>{label}</b><small>{fbShort(url)}</small></span><ArrowUpRight aria-hidden className="fblink__arrow" />
      </a>
      <button type="button" className="fblink__copy" onClick={onCopy} aria-label="Copy Facebook link" title="Copy link"><Copy aria-hidden /></button>
    </span>
  )
}

/** Facebook on the full profile. `access` (from fbAccess) is passed only while a match is active. */
export function FbProfileLine({ person, access, name, onCopy, label }) {
  if (!person?.facebook) return <p className="fbline"><FbMark className="is-off" /> No Facebook link on this Hustly profile (it's optional).</p>
  if (!access) return <p className="fbline"><FbMark /> Facebook link on profile <span className="fbline__lock"><Lock aria-hidden /> shared only after you both match and they choose to share</span></p>
  if (access.other.status === 'waiting') return <p className="fbline"><FbMark /> Facebook link on profile <span className="fbline__lock"><Lock aria-hidden /> {name} hasn't shared it with you yet</span></p>
  return (
    <div className="fbline fbline--open">
      <FbLink url={access.other.url} label={label} onCopy={() => onCopy(access.other.url)} />
      {access.other.simulated && <span className="simtag">Demo link · sharing simulated</span>}
    </div>
  )
}
