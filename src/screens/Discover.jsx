// SCR05 Discover Teams · SCR06 Discover Members · SCR12 empty / error states
import { useEffect, useMemo, useState } from 'react'
import { AnimatePresence, animate, motion, useMotionValue, useTransform, useReducedMotion } from 'motion/react'
import { AlertTriangle, ArrowRight, Bookmark, BookmarkCheck, Check, CircleHelp, LayoutGrid, List, RotateCcw, SlidersHorizontal, X, Info, Users, RefreshCw, Star, Sparkles, EyeOff, Filter, CalendarClock } from 'lucide-react'
import { COMPETITIONS, TEAMS } from '../data/mock.js'
import { recommend, scorePair, profileIdOf } from '../engine/matching.js'
import { navigate, useRoute, useStore, useUI, matchKey, reciprocal } from '../state/store.jsx'
import { EMPTY_FILTERS, activeFilterCount, friendCovers, isHiddenFor, isPaused, overlap, pairOf, passesFilters, priorityLeft, PRIORITY_PER_DAY, receivedPriority, selfIdOf, slotsOf, slotLabel, trustBadges, promptsOf, PROMPTS } from '../state/extras.js'
import { PEOPLE } from '../data/mock.js'
import { given } from '../engine/matching.js'
import { useMatchActions, nameOf } from '../state/actions.js'
import MatchCard from '../components/MatchCard.jsx'
import { Avatar, Badge, Button, EmptyState, IconButton, Label, Meter, ScoreTile, Segmented, StickerStar, StickerDot, StickerPiece, Slots, cx } from '../components/ui.jsx'

export default function Discover() {
  const path = useRoute()
  const { state, dispatch, world } = useStore()
  const { ui, open } = useUI()
  const actions = useMatchActions()
  const persona = state.persona
  const isLeader = persona === 'u-quan'
  const q = state.queue[persona]
  const view = path.endsWith('/list') ? 'list' : state.view[persona]
  const setView = (v) => { dispatch({ type: 'view', view: v }); navigate(v === 'list' ? '/match/discover/list' : '/match/discover') }
  const [aiDismissed, setAiDismissed] = useState(false)
  const [exitDir, setExitDir] = useState(0)

  const resultFor = (id) => (isLeader ? scorePair(id, 't-nextwave', world, 'team') : scorePair('u-linh', id, world, 'user', { prefsSkipped: state.prefsSkipped['u-linh'] }))
  // §3.4 quick filters, §3.11 pair mode (needs two open slots), §3.13/§3.15 hidden profiles.
  const pair = !isLeader ? pairOf(state) : null
  const filters = { ...EMPTY_FILTERS, ...(state.filters[persona] || {}), ...(pair ? { slots2: true } : {}) }
  const shows = (id) => !state.decisions[persona][id] && !isHiddenFor(state, persona, id) && passesFilters(id, filters, world, persona)
  const ahead = q ? q.ids.slice(q.pos).filter(shows) : []
  const currentId = ahead[0] || null
  const current = useMemo(() => (currentId ? resultFor(currentId) : null), [currentId, world]) // eslint-disable-line react-hooks/exhaustive-deps
  const upcoming = ahead.slice(1, 3)
  // §3.2: profiles in the deck that are already interested in me (count only, until I act)
  const likers = ahead.filter((id) => reciprocal(state, persona, id))
  const likersFirst = likers.length > 0 && likers.every((id, i) => ahead[i] === id)

  const act = (kind) => {
    if (!currentId) return
    setExitDir(kind === 'skip' ? -1 : kind === 'save' ? 2 : 1)
    if (kind === 'skip') actions.skip(currentId)
    else if (kind === 'save') actions.save(currentId, true)
    else if (kind === 'priority') open({ type: 'priority', id: currentId })
    else actions.interested(currentId)
  }

  // Keyboard: ← skip · → interested · S save · U undo · D details
  useEffect(() => {
    if (view !== 'cards') return
    const onKey = (e) => {
      if (ui.modal || e.metaKey || e.ctrlKey || e.altKey || !document.querySelector('.deck')) return
      const tag = document.activeElement?.tagName
      if (['INPUT', 'TEXTAREA', 'SELECT'].includes(tag)) return
      if (document.querySelector('.demo__panel')?.contains(document.activeElement)) return
      if (e.key === 'ArrowLeft') { e.preventDefault(); act('skip') }
      else if (e.key === 'ArrowRight') { e.preventDefault(); act('interested') }
      else if (e.key.toLowerCase() === 's') act('save')
      else if (e.key.toLowerCase() === 'p') act('priority')
      else if (e.key.toLowerCase() === 'u' && state.lastSkip[persona]) actions.undo()
      else if (e.key.toLowerCase() === 'd' && currentId) open({ type: 'compat', id: currentId })
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }) // re-bind each render so handlers see fresh state

  // ---------- Blocking states ----------
  const nw = world.teams['t-nextwave']
  const linhTeam = world.teamOf['u-linh']
  if (!isLeader && linhTeam) {
    const t = world.teams[linhTeam]
    const m = state.matches[matchKey(persona, linhTeam)]
    return (
      <Wrap>
        <EmptyState sticker={<StickerDot />} title={`You're on ${t.name}.`} actions={<>{m && <Button iconRight={ArrowRight} onClick={() => navigate(`/match/connect/${encodeURIComponent(m.id)}`)}>Open your team</Button>}<Button variant="secondary" onClick={() => navigate('/')}>Back to competition</Button></>}>
          Discovery is paused for {COMPETITIONS.bic26.short} because you've joined a team. Each student can be in one team per competition.
        </EmptyState>
      </Wrap>
    )
  }
  if (isLeader && (nw.members.length >= nw.capacity || !nw.recruiting)) {
    return (
      <Wrap>
        <EmptyState sticker={<StickerDot />} title="The Next Wave is complete." actions={<><Button iconRight={ArrowRight} onClick={() => navigate('/match/matches')}>See your matches</Button><Button variant="secondary" onClick={() => navigate('/')}>Back to competition</Button></>}>
          Your team is full ({nw.members.length}/{nw.capacity}), so recruitment closed automatically and you no longer appear in recommendations.
        </EmptyState>
      </Wrap>
    )
  }
  if (!q && view !== 'list') {
    return (
      <Wrap>
        <EmptyState sticker={<StickerPiece />} title="Let's set up matching first." actions={<><Button iconRight={ArrowRight} onClick={() => open({ type: 'mode' })}>Find your match</Button><Button variant="secondary" icon={List} onClick={() => setView('list')}>Browse manually</Button></>}>
          Answer a few questions so we can rank {isLeader ? 'candidates' : 'teams'} for you — or browse the full list.
        </EmptyState>
      </Wrap>
    )
  }

  // Counter and pips follow the filtered deck: cards already decided + cards still to see.
  const seenN = q ? q.ids.slice(0, q.pos).filter((id) => passesFilters(id, filters, world, persona)).length : 0
  const total = seenN + ahead.length
  const pos = seenN
  const nFilters = activeFilterCount(state.filters[persona])
  const left = priorityLeft(state, persona)

  return (
    <div className="discover">
      <header className="disc-head">
        <div>
          <Label className="on-dark-muted">Discover · {COMPETITIONS.bic26.short}</Label>
          <h1 className="disc-head__title">{isLeader ? <>Candidates for <em>The Next Wave</em></> : <>Teams that need <em>you</em></>}</h1>
        </div>
        <div className="disc-head__tools">
          <Segmented size="sm" label="View" value={view} onChange={setView} options={[{ value: 'cards', label: 'Cards', icon: LayoutGrid }, { value: 'list', label: 'List', icon: List }]} />
          <button type="button" className={cx('fbtn', nFilters > 0 && 'is-on')} onClick={() => open({ type: 'filters' })} aria-label={`Filters${nFilters ? `, ${nFilters} on` : ''}`}><Filter aria-hidden /><span>Filters</span>{nFilters > 0 && <i>{nFilters}</i>}</button>
          <Button size="sm" variant="ghost" icon={SlidersHorizontal} onClick={() => navigate('/match/preferences/edit')}>Preferences</Button>
        </div>
      </header>

      {state.aiDown && !aiDismissed && (
        <div className="banner banner--warning" role="status">
          <AlertTriangle aria-hidden />
          <p><b>AI temporarily unavailable.</b> Scores use keyword rules for now — related skills (like “SPSS” for research) may be missed. You can still explore.</p>
          <div className="banner__act">
            <Button size="sm" variant="ink" icon={RefreshCw} onClick={() => navigate('/match/analyzing')}>Try again</Button>
            <Button size="sm" variant="ghost-ink" onClick={() => setAiDismissed(true)}>Continue without AI</Button>
          </div>
        </div>
      )}
      {isPaused(state, persona) && (
        <div className="banner banner--warning banner--compact" role="status">
          <EyeOff aria-hidden />
          <p><b>Your profile is paused.</b> <span className="banner__more">{isLeader ? 'Candidates' : 'Teams'} don't see you in their recommendations. You can still browse.</span></p>
          <div className="banner__act"><Button size="sm" variant="ink" onClick={() => dispatch({ type: 'pause', value: false })}>Unpause</Button></div>
        </div>
      )}
      {pair && (
        <div className="banner banner--info banner--compact" role="status">
          <Users aria-hidden />
          <p><b>Finding a team with {given(PEOPLE[pair.friendId])}.</b> <span className="banner__more">Only teams with 2 or more open slots are shown, and you join together.</span></p>
          <div className="banner__act"><Button size="sm" variant="ghost-ink" onClick={() => open({ type: 'pair' })}>Change</Button></div>
        </div>
      )}
      {view === 'cards' && likers.length > 0 && !likersFirst && (
        <div className="banner banner--success banner--compact banner--likers" role="status">
          <Sparkles aria-hidden />
          <p><b>{likers.length} {isLeader ? (likers.length > 1 ? 'candidates are' : 'candidate is') : (likers.length > 1 ? 'teams are' : 'team is')} already interested in you.</b> <span className="banner__more">Say yes back and it's a match straight away.</span></p>
          <div className="banner__act"><Button size="sm" variant="ink" icon={Sparkles} onClick={() => dispatch({ type: 'promote', ids: likers })}>Show them first</Button></div>
        </div>
      )}
      {state.prefsSkipped[persona] && (
        <div className="banner banner--info" role="status">
          <Info aria-hidden />
          <p><b>Based on your profile only.</b> Add your role, goal and weekly time for sharper matches.</p>
          <div className="banner__act"><Button size="sm" variant="ink" onClick={() => navigate('/match/preferences/edit')}>Add preferences</Button></div>
        </div>
      )}

      {view === 'list' ? (
        <ListView resultFor={resultFor} />
      ) : (
        <div className="disc-grid">
          <section className="stage" aria-label="Recommendation">
            <div className="stage__meta">
              {likers.length > 0 && !likersFirst && (
                <button type="button" className="likers-pill" onClick={() => dispatch({ type: 'promote', ids: likers })} aria-label={`${likers.length} already interested in you. Show them first`}>
                  <Sparkles aria-hidden />{likers.length} like you · show first
                </button>
              )}
              <span className="counter" aria-live="polite"><b>{String(Math.min(pos + 1, total)).padStart(2, '0')}</b> / {String(total).padStart(2, '0')}</span>
              <span className="pips" aria-hidden>{(() => {
                // A window of at most 20 pips around the current card, so a long deck stays one row
                const n = Math.min(total, 20)
                const start = Math.max(0, Math.min(pos - 4, total - n))
                return Array.from({ length: n }).map((_, k) => { const i = start + k; return <i key={i} className={i < pos ? 'done' : i === pos ? 'on' : ''} /> })
              })()}</span>
            </div>

            {current ? (
              <>
                <div className="deck">
                  {upcoming.map((id, i) => <div key={id} className={`deck__back deck__back--${i + 1} bg-${(TEAMS[id] || world.people[id]).accent}`} aria-hidden />)}
                  <AnimatePresence custom={exitDir} initial={false}>
                    <SwipeCard key={currentId} id={currentId} onDecide={act} exitDir={exitDir}>
                      <MatchCard result={current} world={world} persona={persona} saved={state.saved[persona].includes(currentId)} extra={cardExtra(currentId, current, state, world, persona)} onDetails={() => open({ type: 'compat', id: currentId })} onProfile={() => open({ type: 'profile', id: currentId })} onMore={() => open({ type: 'report', id: currentId })} />
                    </SwipeCard>
                  </AnimatePresence>
                </div>
                <div className="actions" role="group" aria-label="Decide on this recommendation">
                  <IconButton icon={RotateCcw} label="Undo last skip (U)" variant="ghost" size="md" className="actions__undo" disabled={!state.lastSkip[persona]} onClick={actions.undo} />
                  <button className="act act--skip" onClick={() => act('skip')}><X aria-hidden /><span>Skip</span></button>
                  <button className="act act--save" onClick={() => act('save')}>{state.saved[persona].includes(currentId) ? <BookmarkCheck aria-hidden /> : <Bookmark aria-hidden />}<span>Save</span></button>
                  <button className="act act--prio" onClick={() => act('priority')} disabled={left === 0} aria-label={`Priority interest with a note (P). ${left} of ${PRIORITY_PER_DAY} left today`} title={`Priority interest · ${left}/${PRIORITY_PER_DAY} left today`}><Star aria-hidden /><i aria-hidden>{left}</i></button>
                  <button className="act act--yes" onClick={() => act('interested')}><span>Interested</span><ArrowRight aria-hidden /></button>
                </div>
                <p className="keys" aria-hidden><kbd>←</kbd> skip <kbd>S</kbd> save <kbd>P</kbd> priority <kbd>→</kbd> interested <kbd>U</kbd> undo <kbd>D</kbd> details · or drag the card</p>
                <button className="mobile-why" onClick={() => open({ type: 'compat', id: currentId })}>Why this fit? See the full breakdown <ArrowRight aria-hidden /></button>
              </>
            ) : (
              nFilters > 0 && q && q.pos < q.ids.length ? (
                <EmptyState sticker={<StickerStar />} title="Nobody left with these filters" actions={<>
                  <Button icon={Filter} onClick={() => dispatch({ type: 'filters', filters: null })}>Clear filters</Button>
                  <Button variant="secondary" onClick={() => open({ type: 'filters' })}>Change filters</Button>
                </>}>
                  There are still profiles you haven't seen. They just don't match the filters you picked.
                </EmptyState>
              ) : <EmptyState sticker={<StickerStar />} title="You're all caught up!" actions={<>
                <Button icon={SlidersHorizontal} onClick={() => navigate('/match/preferences/edit')}>Edit preferences</Button>
                <Button variant="secondary" icon={List} onClick={() => setView('list')}>Browse all {isLeader ? 'candidates' : 'teams'}</Button>
                <Button variant="ghost-ink" onClick={() => navigate('/match/matches')}>Go to My matches</Button>
              </>}>
                You've seen every recommendation for {COMPETITIONS.bic26.short}. Saved profiles and pending interest are waiting in My matches.
              </EmptyState>
            )}
          </section>

          {current && <Insights key={currentId} result={current} together={overlap(slotsOf(currentId, state), slotsOf(selfIdOf(persona), state))} onOpen={() => open({ type: 'compat', id: currentId })} />}
        </div>
      )}
    </div>
  )
}

const Wrap = ({ children }) => <div className="discover discover--center">{children}</div>

/** Extra, rule-based details for a card: priority note, trust, free time together, a prompt, pair fit. */
export function cardExtra(id, result, state, world, persona) {
  const pair = persona !== 'u-quan' ? pairOf(state) : null
  const prompts = promptsOf(id, state)
  return {
    priority: receivedPriority(state, persona, id),
    badges: trustBadges(id, world, state),
    together: overlap(slotsOf(id, state), slotsOf(selfIdOf(persona), state)).length,
    prompt: prompts[0] ? { q: PROMPTS[prompts[0].q], a: prompts[0].a } : null,
    pair: pair ? { friend: given(PEOPLE[pair.friendId]), covers: friendCovers(pair.friendId, result, world) } : null,
    withPair: persona === 'u-quan' && id === 'u-linh' && pairOf(state) ? given(PEOPLE[pairOf(state).friendId]) : null,
  }
}

/* ---------- Draggable card wrapper (Motion) ---------- */
// Far enough that the card has fully left the screen, whatever its width
const offscreen = () => (typeof window === 'undefined' ? 1200 : window.innerWidth + 120)
function SwipeCard({ id, children, onDecide }) {
  const x = useMotionValue(0)
  const reduce = useReducedMotion()
  const rotate = useTransform(x, [-320, 320], [-10, 10])
  const yes = useTransform(x, [30, 130], [0, 1])
  const no = useTransform(x, [-130, -30], [1, 0])
  return (
    <motion.div className="swipe" style={{ x, rotate }}
      drag={reduce ? false : 'x'} dragElastic={0.6} dragMomentum={false}
      onDragEnd={(_, info) => {
        // No dragSnapToOrigin: it would pull the card back to the centre before the exit
        // animation starts. Only spring back when the drag did not decide anything.
        if (info.offset.x > 130 || info.velocity.x > 700) onDecide('interested')
        else if (info.offset.x < -130 || info.velocity.x < -700) onDecide('skip')
        else animate(x, 0, { type: 'spring', stiffness: 500, damping: 32 })
      }}
      variants={{
        // The next card is already in place under the top one (slightly smaller), so a swipe
        // reveals it instead of fading it in over an empty deck.
        enter: { opacity: 1, y: 10, scale: 0.96 },
        center: { opacity: 1, y: 0, scale: 1, x: 0 },
        // Skip / Interested: the card itself is thrown off the screen, no fade. It carries on
        // from wherever the drag left it, and stays above the next card while it goes.
        exit: (dir) => reduce ? { opacity: 0, zIndex: 5 } : dir === 2
          ? { opacity: 0, y: -80, scale: 0.92, zIndex: 5, transition: { duration: 0.24 } }
          : { x: dir * offscreen(), zIndex: 5, transition: { duration: 0.38, ease: [0.25, 0.6, 0.45, 1] } },
      }}
      initial="enter" animate="center" exit="exit" transition={{ duration: 0.22, ease: [0.2, 0.8, 0.2, 1] }}>
      <motion.span className="stamp stamp--yes" style={{ opacity: yes }} aria-hidden>Interested</motion.span>
      <motion.span className="stamp stamp--no" style={{ opacity: no }} aria-hidden>Skip</motion.span>
      {children}
    </motion.div>
  )
}

/* ---------- AI insights panel (desktop right column) ---------- */
function Insights({ result, together, onOpen }) {
  return (
    <aside className="insights" aria-label="Compatibility insights">
      <div className="insights__head">
        <Label>Compatibility insights</Label>
        <span className="insights__lvl">{result.fallback ? 'Rule-based' : result.level.label}</span>
      </div>
      <ul className="criteria">
        {result.criteria.map((c) => (
          <li key={c.key}>
            <span className="criteria__name">{c.label}<span className="criteria__w">{Math.round(c.weight * 100)}%</span></span>
            <Meter value={c.value} label={c.label} tone="paper" />
            <span className="criteria__v">{c.value === null ? '—' : Math.round(c.value * 100)}</span>
          </li>
        ))}
      </ul>
      {result.unknowns.length > 0 && <p className="insights__fine">— = not set by one side. Left out of the score, not counted against.</p>}
      <div className="insights__free">
        <Label><CalendarClock aria-hidden /> Free at the same time</Label>
        <p>{together.length ? <><b>{together.length} slot{together.length > 1 ? 's' : ''} a week</b> · {together.slice(0, 3).map(slotLabel).join(', ')}{together.length > 3 ? '…' : ''}</> : 'No shared slots yet. Worth discussing.'}</p>
      </div>
      {result.discuss.length > 0 && (
        <div className="insights__discuss">
          <Label>Worth discussing</Label>
          <ul>{result.discuss.slice(0, 3).map((d, i) => <li key={i}><CircleHelp aria-hidden />{d.text}</li>)}</ul>
        </div>
      )}
      <button className="insights__more" onClick={onOpen}>Evidence & full breakdown <ArrowRight aria-hidden /></button>
      <p className="insights__fine">Based on profile data and preferences. A fit score, not a guarantee of team success.</p>
    </aside>
  )
}

/* ---------- List mode (keeps the AS-IS "browse" option, now with fit + reason) ---------- */
function ListView({ resultFor }) {
  const { state, world } = useStore()
  const { open } = useUI()
  const actions = useMatchActions()
  const persona = state.persona
  const isLeader = persona === 'u-quan'
  const rec = useMemo(() => recommend(persona, world), [persona, world])
  const pair = !isLeader ? pairOf(state) : null
  const filters = { ...EMPTY_FILTERS, ...(state.filters[persona] || {}), ...(pair ? { slots2: true } : {}) }
  const rows = rec.ranked.filter((r) => { const id = profileIdOf(persona, r); return !isHiddenFor(state, persona, id) && passesFilters(id, filters, world, persona) })
  if (!rows.length) {
    return <EmptyState sticker={<StickerStar />} title="No matches yet" actions={<Button onClick={() => navigate('/match/preferences/edit')}>Adjust preferences</Button>}>Nobody eligible right now. Try expanding your preferences.</EmptyState>
  }
  return (
    <section className="list" aria-label={isLeader ? 'All eligible candidates' : 'All eligible teams'}>
      <p className="list__meta"><b>{rows.length}</b> eligible · sorted by fit · {rec.excluded.length} hidden by competition rules{rows.length < rec.ranked.length ? ` · ${rec.ranked.length - rows.length} hidden by your filters` : ''}</p>
      <ol className="list__rows">
        {rows.map((r, i) => {
          const id = profileIdOf(persona, r)
          const e = isLeader ? world.people[id] : world.teams[id]
          const d = state.decisions[persona][id]
          const m = state.matches[matchKey(persona, id)]
          const saved = state.saved[persona].includes(id)
          return (
            <li key={id} className={cx('lrow', d && 'is-decided')}>
              <span className="lrow__rank">{String(i + 1).padStart(2, '0')}</span>
              <button className="lrow__main" onClick={() => open({ type: 'profile', id })} aria-label={`Open ${e.name}`}>
                <Avatar id={id} size="md" />
                <span className="lrow__id"><b>{e.name}{receivedPriority(state, persona, id) && <Star className="lrow__prio" aria-label="sent you a priority interest" />}</b><small>{e.school} · {e.major}</small>{!isLeader && <Slots filled={e.members.length} capacity={e.capacity} />}</span>
                <span className="lrow__why">{r.headline}</span>
              </button>
              <ScoreTile score={r.score} level={r.level} size="sm" onClick={() => open({ type: 'compat', id })} fallback={r.fallback} />
              <span className="lrow__act">
                {m ? <Badge tone="success">Matched</Badge>
                  : d === 'interested' ? <Badge tone="info">Interest sent</Badge>
                  : d === 'unavailable' ? <Badge tone="warning">Unavailable</Badge>
                  : (
                    <>
                      {d === 'skipped' && <Badge tone="neutral">Skipped</Badge>}
                      <IconButton size="sm" icon={saved ? BookmarkCheck : Bookmark} label={saved ? `Remove ${e.name} from saved` : `Save ${e.name}`} onClick={() => actions.save(id)} />
                      <Button size="sm" iconRight={ArrowRight} onClick={() => actions.interested(id)}>Interested</Button>
                    </>
                  )}
              </span>
            </li>
          )
        })}
      </ol>
    </section>
  )
}
