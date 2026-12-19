// SCR11 — Connection / next step  +  AD05 team-joining confirmation
import { useEffect, useMemo, useState } from 'react'
import { motion, useReducedMotion } from 'motion/react'
import { ArrowLeft, ArrowRight, ArrowRightLeft, Check, Copy, Loader2, Lock, MailCheck, RefreshCw, Send, UserPlus, X, CircleHelp, PartyPopper, ExternalLink, Hourglass, TimerReset, CalendarClock } from 'lucide-react'
import { COMPETITIONS, PEOPLE, TEAMS } from '../data/mock.js'
import { given, icebreaker, scorePair } from '../engine/matching.js'
import { navigate, useStore, useUI, matchView } from '../state/store.jsx'
import { canExtend, hoursLeft, leftText, overlap, slotLabel, slotsOf, pairOf } from '../state/extras.js'
import { withdrawAfterJoin } from '../state/actions.js'
import { Avatar, Badge, Button, EmptyState, Label, Segmented, SimTag, Slots, StickerStar, StickerDot, StickerBurst, cx } from '../components/ui.jsx'
import { STATUS } from './MyMatches.jsx'
import { FbLink, FbMark, fbAccess, fbShort } from '../components/Facebook.jsx'

const STEPS = ['Matched', 'Talking', 'Invitation', 'Joined']
const STEP_OF = { matched: 0, connecting: 1, invited: 2, joined: 3 }

export default function Connection({ id }) {
  const { state, dispatch, world } = useStore()
  const { toast } = useUI()
  const m = matchView(state, id) // an unstarted match past 72 h reads as expired (§3.8)
  const persona = state.persona
  const isLeader = persona === 'u-quan'
  const visible = m && (isLeader ? m.teamId === 't-nextwave' : m.userId === 'u-linh')
  const perspective = isLeader ? 'team' : 'user'
  const result = useMemo(() => (m ? scorePair(m.userId, m.teamId, world, perspective, { ignoreSkip: true }) : null), [m, world, perspective])
  const [tone, setTone] = useState('friendly')
  const [text, setText] = useState('')
  const [busy, setBusy] = useState(false)
  const [checking, setChecking] = useState(null) // recheck animation
  const [confirmEnd, setConfirmEnd] = useState(false)
  const ice = useMemo(() => (result ? icebreaker(result, world, perspective, tone) : null), [result, world, perspective, tone])
  useEffect(() => { if (ice) setText(ice.text) }, [ice])

  if (!visible) {
    return (
      <div className="discover discover--center">
        <EmptyState sticker={<StickerStar />} title="This connection isn't available" actions={<Button onClick={() => navigate('/match/matches')}>Go to My matches</Button>}>
          It may belong to the other demo persona, or the demo was reset.
        </EmptyState>
      </div>
    )
  }

  const team = world.teams[m.teamId]
  const user = world.people[m.userId]
  const otherName = isLeader ? given(user) : team.name
  const realPair = m.userId === 'u-linh' && m.teamId === 't-nextwave'
  const step = STEP_OF[m.status] ?? -1
  const live = ['matched', 'connecting', 'invited'].includes(m.status)

  const fb = fbAccess(m, isLeader, world, realPair)
  const fbName = isLeader ? given(user) : (fb.other.person ? given(fb.other.person) : team.name)
  const copyFb = async (url) => {
    try { await navigator.clipboard.writeText(url) } catch { /* clipboard blocked */ }
    toast('Facebook link copied', { tone: 'success' })
  }
  const toggleShare = () => dispatch({ type: 'matchPatch', id: m.id, patch: { share: { ...(m.share || {}), [fb.meSide]: !fb.me.shared } } })
  const setStatus = (status, log) => dispatch({ type: 'matchStatus', id: m.id, status, log })
  const copy = async () => {
    try { await navigator.clipboard.writeText(text) } catch { /* clipboard blocked — still continue */ }
    toast('Message copied — paste it into Hustlyspace messages', { tone: 'success' })
    if (m.status === 'matched') setStatus('connecting', 'Conversation started')
  }
  const toggleCheck = (k) => dispatch({ type: 'matchPatch', id: m.id, patch: { checklist: { ...m.checklist, [k]: !m.checklist[k] } } })

  const recheckAndJoin = () => {
    const full = team.members.length >= team.capacity
    setChecking({ i: 0, full })
    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    const ms = reduce ? 80 : 520
    ;[1, 2, 3].forEach((i) => setTimeout(() => setChecking({ i, full }), ms * i))
    setTimeout(() => {
      dispatch({ type: 'join', id: m.id })
      setChecking(null)
      if (full) return
      // §3.13: once you're in, your other pending interests are withdrawn (and the team's, if it's now full)
      const friend = m.userId === 'u-linh' ? pairOf(state)?.friendId : null
      const n = withdrawAfterJoin(state, dispatch, m, team.members.length + (friend ? 2 : 1) >= team.capacity)
      if (n) toast(`${n} pending interest${n > 1 ? 's were' : ' was'} withdrawn, so nobody waits on you.`)
    }, ms * 3.4)
  }

  const together = overlap(slotsOf(m.userId, state), slotsOf(m.teamId, state))
  // Map "worth discussing" items onto the checklist so the AI's caveats travel with the user.
  const bucket = (t) => (/meeting/i.test(t) ? 'schedule' : /goal|ambition/i.test(t) ? 'goals' : /hour|workload/i.test(t) ? 'time' : /role|who does/i.test(t) ? 'roles' : null)
  const note = (k) => result.discuss.find((d) => bucket(d.text) === k)?.text
  const checklist = [
    { k: 'goals', label: 'Competition goals', n: note('goals') },
    { k: 'roles', label: 'Roles and responsibilities', n: note('roles') },
    { k: 'schedule', label: 'Meeting schedule', n: note('schedule') || (together.length ? `You're both free ${together.slice(0, 2).map(slotLabel).join(' and ')}. Try the first one for your first call.` : 'No free slot in common yet. Compare calendars.') },
    { k: 'time', label: 'Weekly commitment', n: note('time') },
  ]
  const doneCount = checklist.filter((c) => m.checklist[c.k]).length

  return (
    <div className="page connect">
      <button className="backlink backlink--dark" onClick={() => navigate('/match/matches')}><ArrowLeft aria-hidden /> My matches</button>
      <header className="connect__head">
        <div className="pair" aria-hidden>
          <Avatar id={isLeader ? m.teamId : m.userId} size="lg" />
          <Avatar id={isLeader ? m.userId : m.teamId} size="lg" />
        </div>
        <div>
          <Label className="on-dark-muted">Connection · {COMPETITIONS.bic26.short}</Label>
          <h1 className="connect__title">Connect with {otherName}</h1>
          <Badge tone={STATUS[m.status].tone}>{STATUS[m.status].label}</Badge>
        </div>
      </header>

      {m.status === 'matched' && (
        <div className={cx('banner', hoursLeft(m, state) <= 12 ? 'banner--warning' : 'banner--info', 'cdue')} role="status">
          <Hourglass aria-hidden />
          <p><b>{leftText(hoursLeft(m, state))}.</b> If neither of you starts the conversation (copy the message, or mark that you're already talking), the match expires and the slot is freed.</p>
          {canExtend(m, state, persona) && <div className="banner__act"><Button size="sm" variant="ghost-ink" icon={TimerReset} onClick={() => { dispatch({ type: 'extend', id: m.id }); toast('Extended by 24 hours. You can do this once.') }}>Extend 24 h</Button></div>}
        </div>
      )}
      {together.length > 0 && live && (
        <p className="cfree"><CalendarClock aria-hidden /> Free at the same time: {together.slice(0, 4).map(slotLabel).join(' · ')}</p>
      )}

      <ol className="stepper" aria-label="Progress to joining a team">
        {STEPS.map((s, i) => (
          <li key={s} className={cx(i < step && 'done', i === step && 'on', step === -1 && 'off')} aria-current={i === step ? 'step' : undefined}>
            <span className="stepper__n">{i < step ? <Check aria-hidden /> : String(i + 1).padStart(2, '0')}</span>{s}
          </li>
        ))}
      </ol>

      {m.status === 'joined' ? (
        <Joined m={m} team={team} user={user} isLeader={isLeader} />
      ) : !live ? (
        <div className="slab slab--paper connect__ended">
          <EmptyState title={m.status === 'expired' ? 'This connection is no longer available' : 'Connection closed'} actions={<Button iconRight={ArrowRight} onClick={() => navigate('/match/discover')}>{isLeader ? 'Find other candidates' : 'Find other teams'}</Button>}>
            {m.log[m.log.length - 1].text}. Nothing changes on either profile.
          </EmptyState>
        </div>
      ) : (
        <div className="connect__grid">
          {/* AI conversation starter (FR13) */}
          <section className="slab slab--paper starter" aria-labelledby="ice-t">
            <div className="starter__head">
              <Label id="ice-t">AI conversation starter</Label>
              <Segmented size="sm" label="Tone" value={tone} onChange={setTone} options={[{ value: 'friendly', label: 'Friendly' }, { value: 'direct', label: 'Straight to the point' }]} />
            </div>
            <label className="sr-only" htmlFor="ice">Opening message</label>
            <textarea id="ice" className="input input--area starter__text" rows={6} value={text} onChange={(e) => setText(e.target.value)} />
            <div className="starter__ground">
              <Label>Grounded in</Label>
              {ice.grounded.map((g) => <span key={g} className="chip chip--ghost">{g}</span>)}
            </div>
            <div className="starter__btns">
              <Button icon={Copy} onClick={copy}>Copy message</Button>
              <Button variant="secondary" icon={RefreshCw} onClick={() => { setText(icebreaker(result, world, perspective, tone).text); toast('Message regenerated from your profiles') }}>Regenerate</Button>
              {m.status === 'matched' && <button className="link link--sm" onClick={() => setStatus('connecting', 'Conversation started')}>Already talking? Skip this</button>}
            </div>
            <p className="fine">Written from both profiles — edit freely. Hustly Match doesn't send messages for you. <SimTag>Template-based, not an LLM</SimTag></p>
          </section>

          {/* Discussion checklist */}
          <section className="slab slab--paper discuss" aria-labelledby="disc-t">
            <div className="discuss__head"><Label id="disc-t">Before joining, discuss</Label><span className="discuss__count">{doneCount}/{checklist.length}</span></div>
            <ul className="checklist">
              {checklist.map((c) => (
                <li key={c.k}>
                  <label className={cx('check', m.checklist[c.k] && 'is-on')}>
                    <input type="checkbox" checked={!!m.checklist[c.k]} onChange={() => toggleCheck(c.k)} />
                    <span className="check__box" aria-hidden>{m.checklist[c.k] && <Check />}</span>
                    <span className="check__txt"><b>{c.label}</b>{c.n && <small><CircleHelp aria-hidden />{c.n}</small>}</span>
                  </label>
                </li>
              ))}
            </ul>
            <div className="contact" aria-labelledby="fb-t">
              <Label id="fb-t">Connect on Facebook</Label>
              {fb.other.status === 'shared' ? (
                <>
                  <FbLink url={fb.other.url} label={isLeader ? `${fbName} on Facebook` : `${fbName} · ${team.name} leader`} onCopy={() => copyFb(fb.other.url)} />
                  {fb.other.simulated && <SimTag>Demo link · {fbName}'s sharing is simulated</SimTag>}
                </>
              ) : fb.other.status === 'waiting' ? (
                <p className="contact__note"><Lock aria-hidden /> {fbName} has a Facebook link on their profile. It shows here once they choose to share it.</p>
              ) : (
                <p className="contact__note"><FbMark className="is-off" /> {fbName} hasn't added a Facebook link to their Hustly profile (it's optional). Keep talking through Hustlyspace messages.</p>
              )}
              {fb.me.url ? (
                <label className="privacy">
                  <input type="checkbox" checked={fb.me.shared} onChange={toggleShare} />
                  <span className="demo__toggle" aria-hidden />
                  <span><b>Share my Facebook with {otherName}</b><small><Lock aria-hidden /> {fb.me.shared ? `Sharing ${fbShort(fb.me.url)}. Turn it off any time.` : 'Off by default. Only shared with your consent.'}</small></span>
                </label>
              ) : (
                <p className="contact__note">Your Hustly profile has no Facebook link to share. <button type="button" className="link link--sm" onClick={() => toast('Add it under Hustlyspace → Profile → Social links (an existing Hustlyspace page). It stays optional.')}>How to add one</button></p>
              )}
            </div>
          </section>

          {/* Next step — AD05 */}
          <section className="slab slab--ink nextstep" aria-labelledby="ns-t" aria-busy={!!checking}>
            <Label id="ns-t">Next step</Label>
            {checking ? (
              <Recheck checking={checking} team={team} user={user} />
            ) : isLeader ? (
              <LeaderStep m={m} realPair={realPair} user={user} busy={busy} setBusy={setBusy} setStatus={setStatus} onAccept={recheckAndJoin} />
            ) : (
              <CandidateStep m={m} realPair={realPair} team={team} busy={busy} setBusy={setBusy} setStatus={setStatus} onAccept={recheckAndJoin} dispatch={dispatch} />
            )}
            {!checking && (
              <div className="nextstep__end">
                {confirmEnd ? (
                  <span className="confirm">End this connection? <Button size="sm" variant="danger" onClick={() => { setStatus('closed', 'Connection ended'); setConfirmEnd(false) }}>End connection</Button><Button size="sm" variant="ghost" onClick={() => setConfirmEnd(false)}>Keep it</Button></span>
                ) : (
                  <button className="link link--dark link--sm" onClick={() => setConfirmEnd(true)}>Not a fit after all? End connection</button>
                )}
              </div>
            )}
          </section>
        </div>
      )}
    </div>
  )
}

function CandidateStep({ m, realPair, team, busy, setBusy, setStatus, onAccept, dispatch }) {
  const { state } = useStore()
  const { toast } = useUI()
  if (m.status === 'invited') {
    return (
      <div className="ns">
        <h2 className="ns__title">{team.name} invited you to join.</h2>
        <p className="ns__txt">Accepting adds you to the team — we'll double-check a slot is still free first.</p>
        <div className="ns__slots"><Slots filled={team.members.length} capacity={team.capacity} /><ArrowRight aria-hidden /><Slots filled={team.members.length + 1} capacity={team.capacity} /></div>
        {!realPair && <SimTag>Invitation simulated for this demo</SimTag>}
        <div className="ns__btns">
          <Button size="lg" icon={UserPlus} onClick={onAccept}>Accept & join</Button>
          <Button variant="ghost" icon={X} onClick={() => setStatus('closed', 'You declined the invitation')}>Decline</Button>
        </div>
      </div>
    )
  }
  if (m.requested) {
    return (
      <div className="ns">
        <h2 className="ns__title">Invitation requested.</h2>
        <p className="ns__txt">Only the team leader can send the official invitation. We'll notify you when it arrives.</p>
        {realPair && <button className="link link--dark link--sm" onClick={() => { dispatch({ type: 'persona', id: 'u-quan' }); toast('Demo: now viewing as Quân') }}><ArrowRightLeft aria-hidden /> Demo: respond as Quân</button>}
      </div>
    )
  }
  return (
    <div className="ns">
      <h2 className="ns__title">Ready to team up?</h2>
      <p className="ns__txt">When you've talked it through, ask {team.name} for an invitation. Matching alone doesn't add you to the team.</p>
      <div className="ns__btns">
        <Button size="lg" icon={Send} loading={busy} onClick={() => {
          setBusy(true)
          setTimeout(() => {
            setBusy(false)
            if (realPair) { dispatch({ type: 'matchPatch', id: m.id, patch: { requested: true } }); setStatus('connecting', 'You asked for an invitation') }
            else setStatus('invited', `${team.name} sent you an invitation`)
          }, 700)
        }}>Ask for an invitation</Button>
      </div>
    </div>
  )
}

function LeaderStep({ m, realPair, user, busy, setBusy, setStatus, onAccept }) {
  const { dispatch } = useStore()
  const { toast } = useUI()
  const name = given(user)
  if (m.status === 'invited') {
    return (
      <div className="ns">
        <h2 className="ns__title">Invitation sent to {name}.</h2>
        <p className="ns__txt">They join the moment they accept — if you still have a free slot.</p>
        {realPair ? (
          <button className="link link--dark link--sm" onClick={() => { dispatch({ type: 'persona', id: 'u-linh' }); toast('Demo: now viewing as Linh') }}><ArrowRightLeft aria-hidden /> Demo: respond as Linh</button>
        ) : (
          <div className="ns__sim">
            <SimTag>{name}'s response is simulated</SimTag>
            <div className="ns__btns">
              <Button icon={Check} onClick={onAccept}>Simulate: {name} accepts</Button>
              <Button variant="ghost" onClick={() => setStatus('closed', `${name} declined the invitation`)}>Simulate: declines</Button>
            </div>
          </div>
        )}
      </div>
    )
  }
  return (
    <div className="ns">
      <h2 className="ns__title">{m.requested ? `${name} asked for an invitation.` : `Invite ${name} when you're ready.`}</h2>
      <p className="ns__txt">Only you, as team leader, can send the official invitation. It doesn't add anyone until they accept.</p>
      <div className="ns__btns">
        <Button size="lg" icon={MailCheck} loading={busy} onClick={() => { setBusy(true); setTimeout(() => { setBusy(false); setStatus('invited', `Invitation sent to ${name}`) }, 600) }}>Send team invitation</Button>
      </div>
    </div>
  )
}

function Recheck({ checking, team, user }) {
  const items = ['Competition registration still open', checking.full ? `No free slot — ${team.name} is full` : `Free slot available (${team.members.length}/${team.capacity})`, `Adding ${given(user)} to ${team.name}`]
  return (
    <ol className="recheck" aria-live="polite">
      {items.map((t, i) => {
        const done = checking.i > i
        const bad = checking.full && i === 1 && done
        return (
          <li key={t} className={cx(done && 'done', bad && 'bad', checking.i === i && 'run')}>
            <span className="recheck__ico">{bad ? <X /> : done ? <Check /> : checking.i === i ? <Loader2 className="spin" /> : null}</span>{t}
          </li>
        )
      })}
    </ol>
  )
}

function Joined({ m, team, user, isLeader }) {
  const { toast } = useUI()
  const reduce = useReducedMotion()
  const full = team.members.length >= team.capacity
  return (
    <section className="joined" aria-labelledby="joined-t">
      <StickerStar className="joined__s1" />
      <StickerBurst className="joined__s2" fill="var(--sky)" />
      <Label>Team formed · {COMPETITIONS.bic26.short}</Label>
      <h2 id="joined-t" className="joined__title">{isLeader ? <>{given(user)} joined<br />{team.name}.</> : <>Welcome to<br />{team.name}.</>}</h2>
      <ul className="joined__members">
        {team.members.map((id, i) => (
          <motion.li key={id} initial={reduce ? false : { y: 24, opacity: 0 }} animate={{ y: 0, opacity: 1 }} transition={{ delay: 0.08 * i, type: 'spring', stiffness: 300, damping: 22 }} className={cx(id === user.id && 'is-new')}>
            <Avatar id={id} size="lg" />
            <span>{given(PEOPLE[id])}{id === user.id && <b>new</b>}</span>
          </motion.li>
        ))}
        {Array.from({ length: team.capacity - team.members.length }).map((_, i) => <li key={`o${i}`} className="is-open"><span className="avatar avatar--lg avatar--open">+</span><span>Open</span></li>)}
      </ul>
      <p className="joined__txt">
        {isLeader
          ? full ? `Your team is complete (${team.members.length}/${team.capacity}). Recruitment closed automatically, so no one else sees The Next Wave in recommendations.` : `${team.members.length}/${team.capacity} members — you can keep recruiting.`
          : `You're member ${team.members.length} of ${team.capacity}. Your other open matches for this competition were closed.`}
      </p>
      <div className="joined__btns">
        <Button size="lg" iconRight={ExternalLink} onClick={() => toast("Opens Hustlyspace's existing team registration — outside this prototype.")}>Register the team for {COMPETITIONS.bic26.short}</Button>
        <Button variant="ghost" onClick={() => navigate('/')}>Back to competition</Button>
      </div>
    </section>
  )
}
