import { useState } from 'react'
import { FbProfileLine, contactOf, fbAccess } from '../components/Facebook.jsx'
import { motion, useReducedMotion } from 'motion/react'
import { AlertTriangle, ArrowLeft, ArrowRight, Bookmark, BookmarkCheck, Check, CircleHelp, Compass, ExternalLink, FileText, MessageSquare, Puzzle, Search, ThumbsDown, ThumbsUp, X, Lock, Plus, ArrowRightLeft } from 'lucide-react'
import { CAPS, COMPETITIONS, GOALS, PEOPLE, ROLES, TEAMS, TIMES } from '../data/mock.js'
import { given, rolesOf, scorePair, teamGap } from '../engine/matching.js'
import { navigate, useStore, useUI, matchKey } from '../state/store.jsx'
import { useMatchActions, nameOf } from '../state/actions.js'
import { Avatar, Badge, Button, CapChip, ChoiceTile, Chip, Drawer, Label, Meter, Modal, ScoreTile, SimTag, Slots, StickerBurst, StickerStar, cx } from '../components/ui.jsx'

export default function ModalHost() {
  const { ui, close } = useUI()
  const m = ui.modal
  return (
    <>
      <ModeModal open={m?.type === 'mode'} onClose={close} />
      <CompatDrawer open={m?.type === 'compat'} id={m?.id} onClose={close} />
      <ProfileModal open={m?.type === 'profile'} id={m?.id} onClose={close} />
      <MatchSuccess open={m?.type === 'match'} matchId={m?.matchId} simulated={m?.simulated} onClose={close} />
      <Unavailable open={m?.type === 'unavailable'} id={m?.id} reason={m?.reason} onClose={close} />
    </>
  )
}

/** Shared: compute the result for a profile id from the current persona's point of view. */
export function useResult(id) {
  const { state, world } = useStore()
  if (!id) return null
  const persona = state.persona
  if (persona === 'u-quan') {
    if (!PEOPLE[id]) return null
    return scorePair(id, 't-nextwave', world, 'team')
  }
  if (!TEAMS[id]) return null
  return scorePair('u-linh', id, world, 'user', { prefsSkipped: state.prefsSkipped['u-linh'] })
}

/* =================== SCR02 — Matching mode =================== */
function ModeModal({ open, onClose }) {
  const { state, dispatch, world } = useStore()
  const { toast } = useUI()
  const persona = state.persona
  const [mode, setMode] = useState(null)
  const isLeader = persona === 'u-quan'
  const nw = world.teams['t-nextwave']
  const nwFull = nw.members.length >= nw.capacity || !nw.recruiting
  const inTeam = !!world.teamOf[persona]
  const effective = mode ?? (isLeader ? 'members' : 'team')

  const canContinue = effective === 'team' ? !inTeam : isLeader && !nwFull
  const go = () => {
    onClose()
    setMode(null)
    const has = state.prefs[persona] || state.prefsSkipped[persona]
    navigate(has ? '/match/discover' : '/match/preferences')
  }
  return (
    <Modal open={open} onClose={() => { onClose(); setMode(null) }} size="lg" label="Choose how you want to match" className="mode">
      <Label className="mode__eyebrow">Hustly Match · {COMPETITIONS.bic26.short}</Label>
      <h2 className="mode__title">What's your next move?</h2>
      <p className="mode__sub">Tell us what you're looking for. You can switch later.</p>
      <div className="mode__tiles" role="radiogroup" aria-label="Matching mode">
        <ChoiceTile accent="sky" icon={Search} selected={effective === 'team'} onSelect={() => setMode('team')} title="I'm looking for a team" desc="Discover teams that need your skills." className="mode__tile" />
        <ChoiceTile accent="lilac" icon={Puzzle} selected={effective === 'members'} onSelect={() => setMode('members')} title="I'm looking for teammates" desc="Find the missing pieces of your team." className="mode__tile" />
      </div>

      {/* Business rules surfaced as guidance, not dead ends */}
      {effective === 'team' && inTeam && (
        <div className="note note--warning" role="alert">
          <AlertTriangle aria-hidden />
          <div><b>You're already in {world.teams[world.teamOf[persona]].name} for this competition.</b> Each student can join one team per competition.</div>
        </div>
      )}
      {effective === 'members' && !isLeader && (
        <div className="note note--info">
          <CircleHelp aria-hidden />
          <div>
            <b>You don't lead a team in {COMPETITIONS.bic26.short} yet.</b> Create one on Hustlyspace first, then come back to recruit.
            <div className="note__actions">
              <Button size="sm" variant="secondary" iconRight={ExternalLink} onClick={() => toast("Opens Hustlyspace's existing Create team flow — outside this prototype.")}>Create a team</Button>
              <Button size="sm" variant="ghost-ink" icon={ArrowRightLeft} onClick={() => { dispatch({ type: 'persona', id: 'u-quan' }); toast('Demo: now viewing as Quân, leader of The Next Wave') }}>Demo: switch to a team leader</Button>
            </div>
          </div>
        </div>
      )}
      {effective === 'members' && isLeader && (
        <fieldset className="mode__teams">
          <legend className="label">Recruit for</legend>
          <ChoiceTile selected={!nwFull} disabled={nwFull} onSelect={() => {}} title={nw.name} desc={nwFull ? 'Team is full — recruitment closed' : `You're the leader · ${COMPETITIONS.bic26.short}`}>
            <Slots filled={nw.members.length} capacity={nw.capacity} />
          </ChoiceTile>
        </fieldset>
      )}
      <div className="mode__foot">
        <Button size="lg" iconRight={ArrowRight} disabled={!canContinue} onClick={go}>Continue</Button>
      </div>
    </Modal>
  )
}

/* =================== SCR07 — Compatibility detail =================== */
function CompatDrawer({ open, id, onClose }) {
  const { state, dispatch, world } = useStore()
  const { open: openModal } = useUI()
  const r = useResult(id)
  const actions = useMatchActions()
  const persona = state.persona
  const [why, setWhy] = useState(null)
  if (!r) return <Drawer open={false} onClose={onClose} title="" />
  const fb = state.feedback[`${persona}:${id}`]
  const decided = state.decisions[persona][id]
  const name = nameOf(persona, id)
  const gapBefore = persona === 'u-quan' ? teamGap('t-nextwave', world) : null
  const gapAfter = persona === 'u-quan' ? teamGap('t-nextwave', world, id) : null

  return (
    <Drawer open={open} onClose={onClose} title={persona === 'u-quan' ? `Why ${name} fits` : 'Why you match'} className="compat">
      <div className="compat__hero">
        <ScoreTile score={r.score} level={r.level} size="lg" fallback={r.fallback} />
        <div>
          <p className="compat__headline">{r.headline}</p>
          <p className="compat__disclaimer">A fit score from your profiles and preferences — not a prediction that the team will win.</p>
        </div>
      </div>
      {r.fallback && <div className="note note--warning"><AlertTriangle aria-hidden /><div><b>AI unavailable — rule-based keyword score.</b> Skills that don't literally contain a keyword (e.g. “SPSS”) aren't recognised, so this score may be too low.</div></div>}

      <section className="compat__sec">
        <h3 className="sec-title">Score breakdown</h3>
        <ul className="criteria criteria--lg">
          {r.criteria.map((c) => (
            <li key={c.key}>
              <span className="criteria__name">{c.label}<span className="criteria__w">{Math.round(c.weight * 100)}%</span></span>
              <Meter value={c.value} label={c.label} />
              <span className="criteria__v">{c.value === null ? 'Not set' : `${Math.round(c.value * 100)}`}</span>
            </li>
          ))}
        </ul>
        {r.unknowns.length > 0 && <p className="fine">“Not set” criteria are left out of the score instead of counting against anyone.</p>}
      </section>

      <section className="compat__sec">
        <h3 className="sec-title">What the AI read</h3>
        {r.evidence.length === 0 && <p className="fine">No skills on this profile match what the team needs.</p>}
        <ul className="evidence">
          {r.evidence.map((e) => (
            <li key={e.cap}>
              <span className="evidence__skills">{e.skills.map((s) => <Chip key={s} tone="plain">{s}</Chip>)}</span>
              <ArrowRight className="evidence__arrow" aria-label="suggests" />
              <CapChip cap={e.cap} tone={e.w >= 0.6 ? 'covered' : 'need'} />
              {e.semantic && <span className="evidence__sem">Semantic match — a keyword filter would miss this</span>}
            </li>
          ))}
        </ul>
        <p className="fine">Only skills written on the profile count. Nothing is inferred without evidence.</p>
      </section>

      {gapAfter && (
        <section className="compat__sec">
          <h3 className="sec-title">Your team, with {name}</h3>
          <ul className="gapdiff">
            {gapAfter.rows.map((row, i) => {
              const before = gapBefore.rows[i].status
              const changed = before !== row.status
              return (
                <li key={row.cap} className={cx(changed && 'is-changed')}>
                  <span>{CAPS[row.cap].label}</span>
                  <GapStatus status={before} />
                  <ArrowRight aria-hidden className="gapdiff__arrow" />
                  <GapStatus status={row.status} />
                </li>
              )
            })}
          </ul>
        </section>
      )}

      <div className="compat__cols">
        <section className="compat__sec">
          <h3 className="sec-title">Strong points</h3>
          <ul className="points points--good">
            {r.strengths.map((s, i) => <li key={i}><Check aria-hidden />{s.text}</li>)}
            {r.strengths.length === 0 && <li className="muted">No clear strengths for this pair.</li>}
          </ul>
        </section>
        <section className="compat__sec">
          <h3 className="sec-title">Worth discussing</h3>
          <ul className="points points--discuss">
            {r.discuss.map((s, i) => <li key={i}><CircleHelp aria-hidden />{s.text}</li>)}
            {r.discuss.length === 0 && <li className="muted">Nothing flagged.</li>}
          </ul>
        </section>
      </div>
      {r.missing.length > 0 && (
        <section className="compat__sec">
          <h3 className="sec-title">Missing information</h3>
          <div className="chips">{r.missing.map((x) => <Chip key={x} tone="ghost" icon={CircleHelp}>{x}</Chip>)}</div>
        </section>
      )}

      <section className="compat__sec feedback">
        <h3 className="sec-title">Was this recommendation useful?</h3>
        {fb ? (
          <p className="feedback__thanks"><Check aria-hidden /> Thanks — {fb === 'up' ? 'we’ll show more like this.' : `noted${why ? `: “${why}”` : ''}. We’ll use it to improve recommendations.`}</p>
        ) : (
          <div className="feedback__row">
            <Button size="sm" variant="secondary" icon={ThumbsUp} onClick={() => dispatch({ type: 'feedback', id, value: 'up' })}>Useful</Button>
            {['Skills don’t fit', 'Goals don’t fit', 'Score feels off'].map((w) => (
              <Button key={w} size="sm" variant="secondary" icon={w === 'Skills don’t fit' ? ThumbsDown : undefined} onClick={() => { setWhy(w); dispatch({ type: 'feedback', id, value: 'down' }) }}>{w}</Button>
            ))}
          </div>
        )}
      </section>

      <div className="drawer__foot">
        <Button variant="secondary" icon={ArrowLeft} onClick={onClose}>Back to discovery</Button>
        {!decided && <Button iconRight={ArrowRight} onClick={() => { onClose(); actions.interested(id) }}>Interested</Button>}
        {decided && <Button variant="ghost-ink" onClick={() => { onClose(); openModal({ type: 'profile', id }) }}>View full profile</Button>}
      </div>
    </Drawer>
  )
}

export function GapStatus({ status }) {
  if (status === 'covered') return <Badge tone="success">Covered</Badge>
  if (status === 'unknown') return <Badge tone="unknown">Unknown</Badge>
  return <Badge tone="danger" icon={Plus}>Missing</Badge>
}

/* =================== SCR08 — Full profile =================== */
function ProfileModal({ open, id, onClose }) {
  const { state, world } = useStore()
  const { open: openModal, toast } = useUI()
  const actions = useMatchActions()
  const r = useResult(id)
  if (!id || !r) return <Modal open={false} onClose={onClose} />
  const persona = state.persona
  const isTeam = !!TEAMS[id]
  const e = isTeam ? world.teams[id] : world.people[id]
  const decided = state.decisions[persona][id]
  const saved = state.saved[persona].includes(id)
  const matched = state.matches[matchKey(persona, id)]

  return (
    <Modal open={open} onClose={onClose} size="xl" label={`${e.name} — full profile`} className="profile">
      <button className="backlink" onClick={onClose}><ArrowLeft aria-hidden /> Back to discovery</button>
      <header className="profile__head">
        <Avatar id={id} size="xl" />
        <div className="profile__id">
          <h2 className="profile__name">{e.name}</h2>
          <p className="profile__meta">{e.school} · {e.major}{!isTeam && e.year ? ` · ${e.year}` : ''}{!isTeam && e.location ? ` · ${e.location}` : ''}</p>
          {isTeam && <Slots filled={e.members.length} capacity={e.capacity} />}
        </div>
        <div className="profile__status">
          {matched ? <Badge tone="success">Mutual match</Badge> : decided === 'interested' ? <Badge tone="info">Interest sent</Badge> : decided === 'skipped' ? <Badge tone="neutral">Skipped</Badge> : null}
        </div>
      </header>

      <button className="profile__ai" onClick={() => openModal({ type: 'compat', id })}>
        <ScoreTile score={r.score} level={r.level} size="sm" fallback={r.fallback} />
        <span className="profile__aitxt"><Label>AI compatibility</Label><b>{r.headline}</b><span className="link">View detailed explanation <ArrowRight aria-hidden /></span></span>
      </button>

      {(() => {
        const contact = contactOf(id, world)
        const active = matched && !['closed', 'expired'].includes(matched.status)
        const access = active ? fbAccess(matched, persona === 'u-quan', world, matched.userId === 'u-linh' && matched.teamId === 't-nextwave') : null
        const who = contact ? given(contact) : e.name
        const copyFb = async (url) => { try { await navigator.clipboard.writeText(url) } catch { /* clipboard blocked */ } toast('Facebook link copied', { tone: 'success' }) }
        return <FbProfileLine person={contact} access={access} name={who} onCopy={copyFb} label={isTeam ? `${who} · ${e.name} leader` : `${who} on Facebook`} />
      })()}

      <div className="profile__grid">
        <section>
          <h3 className="sec-title">About</h3>
          <p>{e.bio || <span className="muted">No description yet.</span>}</p>
          {isTeam ? (
            <>
              <h3 className="sec-title">Looking for</h3>
              <div className="chips">{e.lookingFor.map((s) => <Chip key={s} tone="need">{s}</Chip>)}</div>
              <h3 className="sec-title">Recruitment preferences</h3>
              <dl className="specs specs--paper">
                <div><dt>Role</dt><dd>{e.needRole ? ROLES[e.needRole].label : <i className="unset">Not set</i>}</dd></div>
                <div><dt>Goal</dt><dd>{e.goal ? GOALS[e.goal].short : <i className="unset">Not set</i>}</dd></div>
                <div><dt>Time / week</dt><dd>{e.time ? TIMES[e.time].label : <i className="unset">Not set</i>}</dd></div>
                <div><dt>Meets</dt><dd>{e.meeting || <i className="unset">Not set</i>}</dd></div>
              </dl>
            </>
          ) : (
            <>
              <h3 className="sec-title">Skillsets</h3>
              <div className="chips">{e.skills.map((s) => <Chip key={s}>{s}</Chip>)}</div>
              <h3 className="sec-title">Matching preferences</h3>
              <dl className="specs specs--paper">
                <div><dt>Wants to be</dt><dd>{rolesOf(e).length ? rolesOf(e).map((r) => ROLES[r].label).join(', ') : <i className="unset">Not set</i>}</dd></div>
                <div><dt>Goal</dt><dd>{e.goal ? GOALS[e.goal].short : <i className="unset">Not set</i>}</dd></div>
                <div><dt>Time / week</dt><dd>{e.time ? TIMES[e.time].label : <i className="unset">Not set</i>}</dd></div>
              </dl>
            </>
          )}
        </section>
        <section>
          {isTeam ? (
            <>
              <h3 className="sec-title">Members</h3>
              <ul className="members">
                {e.members.map((mid) => {
                  const m = world.people[mid]
                  return (
                    <li key={mid}>
                      <Avatar id={mid} size="sm" />
                      <span><b>{m.name}</b>{mid === e.leader && <span className="members__lead">Leader</span>}<small>{m.skills.join(' · ') || '—'}</small></span>
                    </li>
                  )
                })}
                {Array.from({ length: e.capacity - e.members.length }).map((_, i) => (
                  <li key={`open${i}`} className="members__open"><span className="avatar avatar--sm avatar--open" aria-hidden>+</span><span><b>Open slot</b><small>Could be you</small></span></li>
                ))}
              </ul>
              <h3 className="sec-title">Projects & experience</h3>
              {e.projects.length ? <ul className="plain">{e.projects.map((x) => <li key={x}>{x}</li>)}</ul> : <p className="muted">No projects listed — worth asking about.</p>}
            </>
          ) : (
            <>
              <h3 className="sec-title">Projects</h3>
              {e.projects.length ? (
                <ul className="projects">{e.projects.map((x) => <li key={x.title}><Label>{x.kind}</Label><b>{x.title}</b><small>{x.note}</small></li>)}</ul>
              ) : <p className="muted">No projects listed — not scored down, worth asking about.</p>}
              <h3 className="sec-title">Competitions</h3>
              {e.competitions.length ? <ul className="plain">{e.competitions.map((x) => <li key={x}>{x}</li>)}</ul> : <p className="muted">First competition.</p>}
              <h3 className="sec-title">CV</h3>
              <p className="cvline">{e.cv ? <><FileText aria-hidden /> CV on file <Lock aria-hidden className="cvline__lock" /> <span className="muted">shared after a mutual match</span></> : <span className="muted">No CV uploaded.</span>}</p>
            </>
          )}
        </section>
      </div>

      <div className="profile__foot">
        {matched ? (
          <Button iconRight={MessageSquare} onClick={() => { onClose(); navigate(`/match/connect/${encodeURIComponent(matched.id)}`) }}>Continue connection</Button>
        ) : decided === 'interested' ? (
          <p className="muted">Interest sent — you'll match if {nameOf(persona, id)} is interested too.</p>
        ) : (
          <>
            <Button variant="secondary" icon={X} onClick={() => { onClose(); actions.skip(id) }} disabled={decided === 'skipped' || decided === 'unavailable'}>Skip</Button>
            <Button variant="secondary" icon={saved ? BookmarkCheck : Bookmark} onClick={() => actions.save(id)}>{saved ? 'Saved' : 'Save'}</Button>
            <Button iconRight={ArrowRight} onClick={() => { onClose(); actions.interested(id) }} disabled={decided === 'unavailable'}>Interested</Button>
          </>
        )}
      </div>
    </Modal>
  )
}

/* =================== SCR09 — Mutual match success =================== */
function MatchSuccess({ open, matchId, simulated, onClose }) {
  const { state } = useStore()
  const reduce = useReducedMotion()
  const m = matchId && state.matches[matchId]
  if (!m) return <Modal open={false} onClose={onClose} />
  const persona = state.persona
  const other = persona === 'u-quan' ? PEOPLE[m.userId] : TEAMS[m.teamId]
  const meId = persona === 'u-quan' ? m.teamId : m.userId
  const otherId = persona === 'u-quan' ? m.userId : m.teamId
  const otherName = persona === 'u-quan' ? given(other) : other.name
  const enter = (dir) => (reduce ? { opacity: 0 } : { x: dir * 140, rotate: dir * 8, opacity: 0 })
  return (
    <Modal open={open} onClose={onClose} size="md" tone="ink" label="Mutual match" className="success">
      <div className="success__stage" aria-hidden>
        <StickerStar className="success__s1" />
        <StickerBurst className="success__s2" fill="var(--sage)" />
        <motion.div className="success__card success__card--l" initial={enter(-1)} animate={{ x: 0, rotate: -4, opacity: 1 }} transition={{ type: 'spring', stiffness: 260, damping: 20, delay: 0.1 }}>
          <Avatar id={meId} size="lg" /><span>{persona === 'u-quan' ? 'The Next Wave' : 'You'}</span>
          <i className="success__knob success__knob--out" />
        </motion.div>
        <motion.div className="success__card success__card--r" initial={enter(1)} animate={{ x: 0, rotate: 4, opacity: 1 }} transition={{ type: 'spring', stiffness: 260, damping: 20, delay: 0.1 }}>
          <i className="success__knob success__knob--in" />
          <Avatar id={otherId} size="lg" /><span>{otherName}</span>
        </motion.div>
        <motion.span className="success__click" initial={reduce ? { opacity: 0 } : { scale: 0, rotate: -20 }} animate={{ scale: 1, rotate: -8, opacity: 1 }} transition={{ delay: 0.55, type: 'spring', stiffness: 400, damping: 14 }}>click.</motion.span>
      </div>
      <h2 className="success__title">You've found a teammate!</h2>
      <p className="success__sub">{persona === 'u-quan' ? `You and ${otherName} are both interested in working together.` : `You and ${otherName} are both interested in working together.`}</p>
      <dl className="specs specs--dark">
        <div><dt>Competition</dt><dd>{COMPETITIONS.bic26.name}</dd></div>
        <div><dt>Status</dt><dd><Check aria-hidden className="inline-ico" /> Mutual interest confirmed</dd></div>
      </dl>
      <div className="success__actions">
        <Button size="lg" iconRight={MessageSquare} onClick={() => { onClose(); navigate(`/match/connect/${encodeURIComponent(m.id)}`) }} data-autofocus>Start a conversation</Button>
        <Button variant="ghost" icon={Compass} onClick={onClose}>Keep discovering</Button>
      </div>
      <p className="success__fine">Matching doesn't add anyone to the team yet — you'll both confirm first.{simulated && <> <SimTag>{otherName}'s interest is simulated</SimTag></>}</p>
    </Modal>
  )
}

/* =================== SCR12 — Availability changed =================== */
function Unavailable({ open, id, reason, onClose }) {
  const { state } = useStore()
  if (!id) return <Modal open={false} onClose={onClose} />
  const persona = state.persona
  const name = nameOf(persona, id)
  const text = {
    teamFull: { t: 'Your team is already full', d: 'The Next Wave reached 4/4, so recruitment closed automatically.' },
    candidateTaken: { t: `${name} just joined another team`, d: 'Their availability changed after the recommendation was made.' },
    youJoined: { t: "You've already joined a team", d: 'Each student can join one team per competition.' },
  }[reason] || { t: 'This team is now full', d: `${name}'s last slot was filled moments ago. Your interest wasn't sent.` }
  return (
    <Modal open={open} onClose={onClose} size="sm" label={text.t} className="unavail">
      <div className="unavail__icon" aria-hidden><AlertTriangle /></div>
      <h2 className="unavail__title">{text.t}</h2>
      <p>{text.d}</p>
      <p className="fine">We re-check availability before saving any interest, so you never wait on a team that can't take you.</p>
      <div className="unavail__actions">
        <Button iconRight={ArrowRight} onClick={onClose} data-autofocus>{persona === 'u-quan' ? 'Back to candidates' : 'Find other teams'}</Button>
      </div>
    </Modal>
  )
}
