// SCR10 — My matches: Matched · Pending · Saved
import { ArrowRight, Clock, Eye, Trash2, Undo2, ArrowRightLeft, Lock, Hourglass, TimerReset, ThumbsUp, ThumbsDown } from 'lucide-react'
import { COMPETITIONS, PEOPLE, TEAMS } from '../data/mock.js'
import { scorePair, given } from '../engine/matching.js'
import { navigate, useStore, useUI, matchesFor, otherSideId, matchKey } from '../state/store.jsx'
import { useMatchActions } from '../state/actions.js'
import { Avatar, Badge, Button, EmptyState, Label, Segmented, SimTag, StickerBurst, StickerStar, cx } from '../components/ui.jsx'
import { FbMark, fbAccess } from '../components/Facebook.jsx'
import { canExtend, hoursLeft, leftText, votesFor } from '../state/extras.js'

export const STATUS = {
  matched: { tone: 'success', label: 'Mutual match' },
  connecting: { tone: 'info', label: 'Talking' },
  invited: { tone: 'info', label: 'Invitation sent' },
  joined: { tone: 'success', label: 'Joined team' },
  closed: { tone: 'neutral', label: 'Closed' },
  expired: { tone: 'warning', label: 'No longer available' },
}

export default function MyMatches({ tab }) {
  const { state, dispatch, world } = useStore()
  const { open, toast } = useUI()
  const actions = useMatchActions()
  const persona = state.persona
  const isLeader = persona === 'u-quan'
  const matches = matchesFor(state, persona)
  const matchedIds = new Set(matches.map((m) => otherSideId(persona, m)))
  const pending = Object.entries(state.decisions[persona]).filter(([id, d]) => d === 'interested' && !matchedIds.has(id)).map(([id]) => id)
  const saved = state.saved[persona].filter((id) => !matchedIds.has(id))
  const score = (id) => (isLeader ? scorePair(id, 't-nextwave', world, 'team') : scorePair('u-linh', id, world, 'user'))
  const nameOf = (id) => (isLeader ? PEOPLE[id].name : TEAMS[id].name)
  const meta = (id) => (isLeader ? `${PEOPLE[id].school} · ${PEOPLE[id].major}` : `${TEAMS[id].school} · ${world.teams[id].members.length}/${TEAMS[id].capacity} members`)
  const setTab = (t) => navigate(`/match/matches/${t}`)

  return (
    <div className="page matches">
      <header className="disc-head">
        <div>
          <Label className="on-dark-muted">My matches · {COMPETITIONS.bic26.short}</Label>
          <h1 className="disc-head__title">Your connections</h1>
          <p className="on-dark-muted">Everyone you've shown interest in, matched with, or saved for later.</p>
        </div>
      </header>
      <Segmented label="Filter matches" value={tab} onChange={setTab} options={[
        { value: 'matched', label: 'Matched', count: matches.length },
        { value: 'pending', label: 'Pending', count: pending.length },
        { value: 'saved', label: isLeader ? 'Shortlist' : 'Saved', count: saved.length },
      ]} />

      <div className="matches__list">
        {tab === 'matched' && (matches.length ? matches.map((m) => {
          const id = otherSideId(persona, m)
          const r = score(id)
          const s = STATUS[m.status]
          const live = ['matched', 'connecting', 'invited', 'joined'].includes(m.status)
          const fb = live ? fbAccess(m, isLeader, world, m.userId === 'u-linh' && m.teamId === 't-nextwave') : null
          const fbWho = isLeader ? given(PEOPLE[id]) : (fb?.other.person ? given(fb.other.person) : nameOf(id))
          return (
            <article key={m.id} className={cx('mrow', !live && 'is-faded')}>
              <Avatar id={id} size="lg" />
              <div className="mrow__id">
                <h2>{nameOf(id)}</h2>
                <p>{meta(id)}</p>
                <Badge tone={s.tone}>{s.label}</Badge>
              </div>
              <span className="mrow__score"><b>{r.score}%</b> fit</span>
              <p className="mrow__last">
                {m.status === 'matched' ? (
                  <span className={cx('mrow__due', hoursLeft(m, state) <= 12 && 'is-urgent')}><Hourglass aria-hidden /> {leftText(hoursLeft(m, state))}. One of you needs to start the conversation.</span>
                ) : m.log[m.log.length - 1].text}
                {canExtend(m, state, persona) && <><br /><button className="link link--sm" onClick={() => { dispatch({ type: 'extend', id: m.id }); toast('Extended by 24 hours. You can do this once.') }}><TimerReset aria-hidden /> Extend 24 h</button></>}
              </p>
              <div className="mrow__act">
                {fb?.other.status === 'shared' && (
                  <a className="fbbtn" href={fb.other.url} target="_blank" rel="noopener noreferrer" title={`Open ${fbWho}'s Facebook${fb.other.simulated ? ' (demo link)' : ''}`}>
                    <FbMark /><span>Facebook</span>
                  </a>
                )}
                {fb?.other.status === 'waiting' && (
                  <span className="fbwait" title={`${fbWho} hasn't shared their Facebook link yet`}><Lock aria-hidden /> Facebook not shared yet</span>
                )}
                <Button variant={live ? 'primary' : 'secondary'} iconRight={ArrowRight} onClick={() => navigate(`/match/connect/${encodeURIComponent(m.id)}`)}>{m.status === 'joined' ? 'Open team' : live ? 'Continue connection' : 'View'}</Button>
              </div>
            </article>
          )
        }) : (
          <EmptyState sticker={<StickerStar />} title="No matches yet" actions={<Button iconRight={ArrowRight} onClick={() => navigate('/match/discover')}>Keep discovering</Button>}>
            A match happens when you and {isLeader ? 'a candidate' : 'a team'} are both interested. {pending.length > 0 && `You have ${pending.length} pending.`}
          </EmptyState>
        ))}

        {tab === 'pending' && (pending.length ? pending.map((id) => {
          const r = score(id)
          const personaCounterpart = (!isLeader && id === 't-nextwave') || (isLeader && id === 'u-linh')
          return (
            <article key={id} className="mrow">
              <Avatar id={id} size="lg" />
              <div className="mrow__id">
                <h2>{nameOf(id)}</h2>
                <p>{meta(id)}</p>
                <Badge tone="neutral" icon={Clock}>Waiting for reply</Badge>
              </div>
              <span className="mrow__score"><b>{r.score}%</b> fit</span>
              <p className="mrow__last">
                You'll match only if they're interested too — no cold messages.
                {personaCounterpart && <><br /><button className="link link--sm" onClick={() => { dispatch({ type: 'persona', id: isLeader ? 'u-linh' : 'u-quan' }); const other = isLeader ? 'u-linh' : 'u-quan'; toast(`Demo: now viewing as ${isLeader ? 'Linh' : 'Quân'} — find ${isLeader ? 'The Next Wave' : 'Linh'} in Discover`); navigate(state.prefs[other] || state.prefsSkipped[other] ? '/match/discover' : '/match/preferences') }}><ArrowRightLeft aria-hidden /> Demo: reply as {isLeader ? 'Linh' : 'Quân'}</button></>}
              </p>
              <div className="mrow__act">
                <Button variant="secondary" icon={Eye} onClick={() => open({ type: 'profile', id })}>View</Button>
                <Button variant="ghost-ink" icon={Undo2} onClick={() => actions.withdraw(id)}>Withdraw</Button>
              </div>
            </article>
          )
        }) : (
          <EmptyState sticker={<StickerBurst />} title="Nothing pending" actions={<Button iconRight={ArrowRight} onClick={() => navigate('/match/discover')}>Discover</Button>}>
            Tap “Interested” on a recommendation and it waits here until the other side responds.
          </EmptyState>
        ))}

        {tab === 'saved' && (saved.length ? saved.map((id) => {
          const r = score(id)
          const d = state.decisions[persona][id]
          return (
            <article key={id} className="mrow">
              <Avatar id={id} size="lg" />
              <div className="mrow__id">
                <h2>{nameOf(id)}</h2>
                <p>{meta(id)}</p>
                {d === 'interested' ? <Badge tone="neutral" icon={Clock}>Waiting for reply</Badge> : <Badge tone="info" icon={null}>Saved</Badge>}
              </div>
              <span className="mrow__score"><b>{r.score}%</b> fit</span>
              <p className="mrow__last">{r.headline}{isLeader && (() => { const v = votesFor(id, r.score, state); return <><br /><span className="mrow__votes"><ThumbsUp aria-hidden /> {v.up}/{v.total} of the team agree{!state.votes[id] && ' · add your vote in the profile'}</span></> })()}</p>
              <div className="mrow__act">
                {d !== 'interested' && d !== 'unavailable' && <Button iconRight={ArrowRight} onClick={() => actions.interested(id)}>Interested</Button>}
                <Button variant="secondary" icon={Eye} onClick={() => open({ type: 'profile', id })}>View</Button>
                <Button variant="ghost-ink" icon={Trash2} onClick={() => actions.save(id)}>Remove</Button>
              </div>
            </article>
          )
        }) : (
          <EmptyState sticker={<StickerBurst fill="var(--sky)" />} title="Nothing saved" actions={<Button iconRight={ArrowRight} onClick={() => navigate('/match/discover')}>Discover</Button>}>
            Not sure yet? Save a profile to come back to it — saving doesn't send anything.
          </EmptyState>
        ))}
      </div>
    </div>
  )
}
