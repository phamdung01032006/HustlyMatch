// Competition home after sign-in (docs/LOGIN_FLOW_PLAN.md §3.4): my team · matches · find more.
import { ArrowRight, CalendarDays, Clock, Search, Sparkles } from 'lucide-react'
import { CAPS, COMPETITIONS, PEOPLE, ROLES, TEAMS } from '../data/mock.js'
import { filterCandidates, filterTeams, given, rolesOf, teamGap } from '../engine/matching.js'
import { navigate, useStore, useUI, matchesFor, otherSideId } from '../state/store.jsx'
import { daysUntil } from '../state/nav.js'
import { useStartFind } from '../state/actions.js'
import { Avatar, Badge, Button, Label, Slots, StickerStar } from '../components/ui.jsx'
import { STATUS } from './MyMatches.jsx'

const comp = COMPETITIONS.bic26
const LIVE = ['matched', 'connecting', 'invited']

export default function Home() {
  const { state, world } = useStore()
  const { open } = useUI()
  const startFind = useStartFind()
  const p = state.persona
  const isLeader = p === 'u-quan'
  const first = given(PEOPLE[p])

  const teamId = isLeader ? 't-nextwave' : world.teamOf[p] || null
  const team = teamId ? world.teams[teamId] : null
  const full = !!team && team.members.length >= team.capacity
  const left = daysUntil(comp.deadline)

  const all = matchesFor(state, p)
  const live = all.filter((m) => LIVE.includes(m.status))
  const listed = all.filter((m) => [...LIVE, 'joined'].includes(m.status))
  const past = all.filter((m) => !LIVE.includes(m.status))
  const nameOf = (id) => (isLeader ? PEOPLE[id].name : TEAMS[id].name)
  const idOf = (m) => otherSideId(p, m)

  // Waiting: I said yes, they haven't yet
  const matchedIds = new Set(all.map(idOf))
  const waiting = Object.entries(state.decisions[p]).filter(([id, d]) => d === 'interested' && !matchedIds.has(id)).map(([id]) => id)
  // Already interested in me (simulated profiles + the other persona)
  const decided = state.decisions[p]
  const eligible = isLeader ? filterCandidates('t-nextwave', world).eligible : filterTeams(p, world).eligible
  const likedMe = eligible.filter((id) => !decided[id] && !matchedIds.has(id) && (isLeader ? world.people[id].likesTeams?.includes('t-nextwave') : world.teams[id].likesUsers?.includes(p)))

  const q = state.queue[p]
  const unseen = q ? Math.max(0, q.ids.length - q.pos) : null
  const asked = !!state.prefs[p] || !!state.prefsSkipped[p]
  const canFind = !full && !(!isLeader && team)

  return (
    <div className="page container home">
      <header className="home__head">
        <div>
          <Label>{comp.short} · {left === null ? comp.registration : left > 1 ? `${left} days left to register` : left === 1 ? 'Registration closes tomorrow' : left === 0 ? 'Registration closes today' : 'Registration closed'}</Label>
          <h1 className="home__title">Hi {first}.</h1>
        </div>
        <a className="link link--dark" href="#/">Competition page <ArrowRight aria-hidden /></a>
      </header>

      {/* 1 — My team */}
      <section className="slab slab--paper hblock" aria-labelledby="h-team">
        <Label id="h-team">My team</Label>
        {team ? <TeamBlock team={team} world={world} full={full} isLeader={isLeader} onOpen={() => { const m = !isLeader && all.find((x) => x.status === 'joined'); navigate(m ? `/match/connect/${encodeURIComponent(m.id)}` : '/') }} /> : (
          <div className="hteam">
            <h2 className="hblock__title">You don't have a team yet.</h2>
            <p className="hblock__txt">
              {rolesOf(state.prefs[p]).length ? <>You're looking as <b>{rolesOf(state.prefs[p]).map((r) => ROLES[r].label).join(' / ')}</b>. </> : 'Tell us the role you bring when you press Find. '}
              Teams of {comp.teamSize[0]}–{comp.teamSize[1]} are formed before {comp.deadline}.
            </p>
          </div>
        )}
      </section>

      {/* 2 — Matches */}
      <section className="slab slab--paper hblock" aria-labelledby="h-match">
        <div className="hblock__bar">
          <Label id="h-match">Matches</Label>
          {live.length > 0 && <Badge tone="success" icon={null}>{live.length}</Badge>}
        </div>
        {full ? (
          <>
            <p className="hblock__txt">{past.length ? `${past.length} past match${past.length > 1 ? 'es' : ''}, now closed or joined.` : 'No match history.'}</p>
            <a className="link" href="#/match/matches">History <ArrowRight aria-hidden /></a>
          </>
        ) : (
          <>
            <ul className="hlist">
              {listed.slice(0, 3).map((m) => {
                const id = idOf(m)
                return (
                  <li key={m.id}>
                    <button type="button" className="hrow hrow--live" onClick={() => navigate(`/match/connect/${encodeURIComponent(m.id)}`)}>
                      <Avatar id={id} size="md" />
                      <span className="hrow__txt"><b>{nameOf(id)}</b><small>{isLeader ? 'matched with your team' : 'matched with you'}</small></span>
                      <Badge tone={STATUS[m.status].tone}>{STATUS[m.status].label}</Badge>
                      <ArrowRight className="hrow__go" aria-hidden />
                    </button>
                  </li>
                )
              })}
              {waiting.slice(0, listed.length ? 2 : 3).map((id) => (
                <li key={id}>
                  <div className="hrow">
                    <Avatar id={id} size="md" />
                    <span className="hrow__txt"><b>{nameOf(id)}</b><small><Clock aria-hidden /> Waiting for {isLeader ? given(PEOPLE[id]) : 'them'} to reply</small></span>
                  </div>
                </li>
              ))}
              {likedMe.slice(0, 2).map((id) => (
                <li key={id}>
                  <button type="button" className="hrow" onClick={() => open({ type: 'profile', id })}>
                    <Avatar id={id} size="md" />
                    <span className="hrow__txt"><b>{nameOf(id)}</b><small><Sparkles aria-hidden /> {isLeader ? 'is interested in your team' : 'is interested in you'}</small></span>
                    <ArrowRight className="hrow__go" aria-hidden />
                  </button>
                </li>
              ))}
            </ul>
            {!listed.length && !waiting.length && !likedMe.length && <p className="hblock__txt">No matches yet. When someone says yes to you and you say yes back, it shows up here.</p>}
            <a className="link" href="#/match/matches">See all matches <ArrowRight aria-hidden /></a>
          </>
        )}
      </section>

      {/* 3 — Find */}
      {canFind ? (
        <section className="slab slab--ember hblock hfind" aria-labelledby="h-find">
          <StickerStar className="hfind__star" />
          <Label id="h-find">Find</Label>
          <h2 className="hblock__title">{isLeader ? 'Find teammates' : 'Find a team'}</h2>
          <p className="hblock__txt">{unseen === null ? 'We\u2019ll ask what you\u2019re looking for first' : unseen > 0 ? `${unseen} profile${unseen > 1 ? 's' : ''} not seen yet` : 'You\u2019ve seen everyone for now'}</p>
          <div><Button variant="ink" size="lg" icon={Search} iconRight={ArrowRight} onClick={startFind}>{asked ? 'Continue finding' : 'Start finding'}</Button></div>
        </section>
      ) : (
        <p className="hmore">
          {full ? 'Your team is complete.' : 'You\u2019re on a team.'}{' '}
          {isLeader && <button type="button" className="link link--sm" onClick={startFind}>Browse candidates anyway</button>}
        </p>
      )}
    </div>
  )
}

function TeamBlock({ team, world, full, isLeader, onOpen }) {
  const gap = teamGap(team.id, world)
  const missing = (gap.missingCaps.length ? gap.missingCaps : gap.piece ? [gap.piece] : []).slice(0, 2)
  const free = team.capacity - team.members.length
  return (
    <div className="hteam">
      <div className="hteam__top">
        <Avatar id={team.id} size="lg" />
        <div>
          <h2 className="hblock__title">{team.name}</h2>
          <Slots filled={team.members.length} capacity={team.capacity} />
        </div>
      </div>
      <ul className="hteam__who">
        {team.members.map((id) => <li key={id}><Avatar id={id} size="sm" />{given(PEOPLE[id])}</li>)}
      </ul>
      {full ? (
        <>
          <p className="hblock__txt"><b>Team complete.</b> Next up:</p>
          <ol className="hrounds">
            {comp.rounds.map((r) => <li key={r.title}><CalendarDays aria-hidden /><span>{r.date}</span>{r.title}</li>)}
          </ol>
        </>
      ) : (
        <p className="hblock__txt">
          {free} open slot{free > 1 ? 's' : ''}.{missing.length > 0 && <> Still missing: {missing.map((c, i) => <span key={c}>{i > 0 && ', '}<b>{CAPS[c].label}</b></span>)}.</>}
        </p>
      )}
      {!isLeader && <Button variant="secondary" size="sm" iconRight={ArrowRight} onClick={onOpen}>Open your team</Button>}
    </div>
  )
}
