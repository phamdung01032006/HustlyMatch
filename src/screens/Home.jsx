// Competition home after sign-in (docs/PROGRESS.md §3): my team · matches · find more.
import { AlertTriangle, ArrowRight, BellRing, CalendarDays, Clock, EyeOff, Hourglass, Search, Sparkles, Star, Users, UserCog, Frown, Meh, Smile, Check } from 'lucide-react'
import { CAPS, COMPETITIONS, PEOPLE, ROLES, TEAMS } from '../data/mock.js'
import { filterCandidates, filterTeams, given, rolesOf, teamGap } from '../engine/matching.js'
import { navigate, useStore, useUI, matchesFor, otherSideId } from '../state/store.jsx'
import { daysUntil } from '../state/nav.js'
import { useStartFind } from '../state/actions.js'
import { Avatar, Badge, Button, Label, Slots, StickerStar, SimTag, cx } from '../components/ui.jsx'
import { CHECKIN_DEMO_STAT, checkinDue, completeness, hoursLeft, isHiddenFor, isPaused, leftText, nudgesFor, pairOf, receivedPriority, selfIdOf } from '../state/extras.js'
import { useMatchActions } from '../state/actions.js'
import { STATUS } from './MyMatches.jsx'

const comp = COMPETITIONS.bic26
const LIVE = ['matched', 'connecting', 'invited']

export default function Home() {
  const { state, world, dispatch } = useStore()
  const { open, toast } = useUI()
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
  const likedMe = eligible.filter((id) => !decided[id] && !matchedIds.has(id) && !isHiddenFor(state, p, id) && (isLeader ? world.people[id].likesTeams?.includes('t-nextwave') : world.teams[id].likesUsers?.includes(p)))

  const q = state.queue[p]
  const aheadIds = q ? q.ids.slice(q.pos).filter((id) => !decided[id] && !isHiddenFor(state, p, id)) : []
  const unseen = q ? aheadIds.length : null
  const asked = !!state.prefs[p] || !!state.prefsSkipped[p]
  const canFind = !full && !(!isLeader && team)
  const nudges = nudgesFor({ state, persona: p, world, matches: all, unseen })
  const picks = canFind ? aheadIds.slice(0, 3) : [] // §3.3: best fits not seen yet (the deck is ranked)
  const due = checkinDue(state, p, all)
  const pair = !isLeader ? pairOf(state) : null

  return (
    <div className="page container home">
      <header className="home__head">
        <div>
          <Label>{comp.short} · {left === null ? comp.registration : left > 1 ? `${left} days left to register` : left === 1 ? 'Registration closes tomorrow' : left === 0 ? 'Registration closes today' : 'Registration closed'}</Label>
          <h1 className="home__title">Hi {first}.</h1>
        </div>
        <a className="link link--dark" href="#/">Competition page <ArrowRight aria-hidden /></a>
      </header>

      {/* Reminders (§3.9), most urgent first */}
      {nudges.slice(0, 2).map((n) => (
        <div key={n.key} className={`banner banner--${n.tone === 'warning' ? 'warning' : n.tone === 'success' ? 'success' : 'info'} banner--compact hnudge`} role="status">
          {n.tone === 'warning' ? <AlertTriangle aria-hidden /> : n.tone === 'success' ? <Star aria-hidden /> : <BellRing aria-hidden />}
          <p>{n.text}{n.note && <> <i>“{n.note}”</i></>}</p>
          <div className="banner__act"><Button size="sm" variant="ink" iconRight={ArrowRight} onClick={() => navigate(n.to)}>Open</Button></div>
        </div>
      ))}

      {/* Check-in, 7 days after joining (§3.14) */}
      {due && <CheckIn persona={p} dispatch={dispatch} toast={toast} team={world.teams[due.teamId]} />}
      {state.checkin[p] && all.some((m) => m.status === 'joined') && (
        <p className="hcheck__done"><Check aria-hidden /> Thanks for the check-in. {CHECKIN_DEMO_STAT}% of teams formed with Hustly Match say it's going well. <SimTag>Demo figure</SimTag></p>
      )}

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
                      <span className="hrow__txt"><b>{nameOf(id)}</b><small>{m.status === 'matched' ? <><Hourglass aria-hidden /> {leftText(hoursLeft(m, state))}</> : isLeader ? 'matched with your team' : 'matched with you'}</small></span>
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
                    <span className="hrow__txt"><b>{nameOf(id)}</b><small>{receivedPriority(state, p, id) ? <><Star aria-hidden /> sent you a priority interest</> : <><Sparkles aria-hidden /> {isLeader ? 'is interested in your team' : 'is interested in you'}</>}</small></span>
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
          {picks.length > 0 && (
            <div className="hpicks">
              <Label>Best fits today</Label>
              <ul>
                {picks.map((id) => (
                  <li key={id}>
                    <button type="button" className="hpick" onClick={() => open({ type: 'profile', id })}>
                      <Avatar id={id} size="sm" /><span>{nameOf(id)}</span>
                      {receivedPriority(state, p, id) && <Star className="hpick__star" aria-label="priority interest" />}
                    </button>
                  </li>
                ))}
              </ul>
            </div>
          )}
          <div><Button variant="ink" size="lg" icon={Search} iconRight={ArrowRight} onClick={startFind}>{asked ? 'Continue finding' : 'Start finding'}</Button></div>
        </section>
      ) : (
        <p className="hmore">
          {full ? 'Your team is complete.' : 'You\u2019re on a team.'}{' '}
          {isLeader && <button type="button" className="link link--sm" onClick={startFind}>Browse candidates anyway</button>}
        </p>
      )}

      {/* 4 — My profile: completeness (§3.7), pause (§3.13), pair (§3.11) */}
      <ProfileBlock state={state} world={world} dispatch={dispatch} toast={toast} open={open} isLeader={isLeader} pair={pair} canFind={canFind} />
    </div>
  )
}

function ProfileBlock({ state, world, dispatch, toast, open, isLeader, pair, canFind }) {
  const p = state.persona
  const self = selfIdOf(p)
  const c = completeness(self, world, state)
  const paused = isPaused(state, p)
  return (
    <section className="slab slab--paper hblock hprof" aria-labelledby="h-prof">
      <div className="hblock__bar"><Label id="h-prof">{isLeader ? 'Team profile' : 'My profile'}</Label><span className="hprof__pct">{c.pct}%</span></div>
      <span className="hprof__bar" role="img" aria-label={`Profile ${c.pct}% complete`}><i style={{ width: `${c.pct}%` }} /></span>
      <p className="hblock__txt">{c.next ? <>Add {c.next} to rank higher when scores are tied.</> : 'Complete. Nice.'}</p>
      <div className="hprof__btns">
        <Button size="sm" variant="secondary" icon={UserCog} onClick={() => navigate('/match/preferences/edit')}>Edit answers & free time</Button>
        {!isLeader && canFind && <Button size="sm" variant="secondary" icon={Users} onClick={() => open({ type: 'pair' })}>{pair ? `Pair: ${PEOPLE[pair.friendId].name.split(' ').slice(-1)[0]}` : 'Find with a friend'}</Button>}
      </div>
      <label className="privacy hprof__pause">
        <input type="checkbox" checked={paused} onChange={() => { dispatch({ type: 'pause', value: !paused }); toast(paused ? 'Your profile shows in recommendations again.' : 'Profile paused. Nobody sees you in recommendations until you turn it back on.') }} />
        <span className="demo__toggle" aria-hidden />
        <span><b>Pause my profile</b><small><EyeOff aria-hidden /> {paused ? 'Hidden from recommendations.' : 'Hide from recommendations, for example once you’ve found a team.'}</small></span>
      </label>
    </section>
  )
}

function CheckIn({ persona, dispatch, toast, team }) {
  const pick = (value) => { dispatch({ type: 'checkin', value }); toast('Thanks. Only Hustly sees this.') }
  return (
    <section className="slab slab--paper hblock hcheck" aria-labelledby="h-check">
      <Label id="h-check">One question · 7 days after joining</Label>
      <h2 className="hblock__title">How's {team.name} going?</h2>
      <div className="hcheck__btns">
        <Button variant="secondary" icon={Smile} onClick={() => pick('good')}>Going well</Button>
        <Button variant="secondary" icon={Meh} onClick={() => pick('ok')}>Okay</Button>
        <Button variant="secondary" icon={Frown} onClick={() => pick('bad')}>Not great</Button>
      </div>
      <p className="fine">Private. Nobody on the team sees your answer.</p>
    </section>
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
