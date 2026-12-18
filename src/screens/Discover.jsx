// SCR05 Discover Teams · SCR06 Discover Members · SCR12 empty / error states
import { useEffect, useMemo, useState } from 'react'
import { AnimatePresence, animate, motion, useMotionValue, useTransform, useReducedMotion } from 'motion/react'
import { AlertTriangle, ArrowRight, Bookmark, BookmarkCheck, Check, CircleHelp, LayoutGrid, List, RotateCcw, SlidersHorizontal, X, Info, Users, RefreshCw } from 'lucide-react'
import { COMPETITIONS, TEAMS } from '../data/mock.js'
import { recommend, scorePair, profileIdOf } from '../engine/matching.js'
import { navigate, useRoute, useStore, useUI, matchKey } from '../state/store.jsx'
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
  const currentId = q && q.pos < q.ids.length ? q.ids[q.pos] : null
  const current = useMemo(() => (currentId ? resultFor(currentId) : null), [currentId, world]) // eslint-disable-line react-hooks/exhaustive-deps
  const upcoming = q ? q.ids.slice(q.pos + 1, q.pos + 3) : []

  const act = (kind) => {
    if (!currentId) return
    setExitDir(kind === 'skip' ? -1 : kind === 'save' ? 2 : 1)
    if (kind === 'skip') actions.skip(currentId)
    else if (kind === 'save') actions.save(currentId, true)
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

  const total = q?.ids.length || 0
  const pos = q?.pos || 0
  const reduce = false

  return (
    <div className="discover">
      <header className="disc-head">
        <div>
          <Label className="on-dark-muted">Discover · {COMPETITIONS.bic26.short}</Label>
          <h1 className="disc-head__title">{isLeader ? <>Candidates for <em>The Next Wave</em></> : <>Teams that need <em>you</em></>}</h1>
        </div>
        <div className="disc-head__tools">
          <Segmented size="sm" label="View" value={view} onChange={setView} options={[{ value: 'cards', label: 'Cards', icon: LayoutGrid }, { value: 'list', label: 'List', icon: List }]} />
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
              <span className="counter" aria-live="polite"><b>{String(Math.min(pos + 1, total)).padStart(2, '0')}</b> / {String(total).padStart(2, '0')}</span>
              <span className="pips" aria-hidden>{Array.from({ length: total }).map((_, i) => <i key={i} className={i < pos ? 'done' : i === pos ? 'on' : ''} />)}</span>
            </div>

            {current ? (
              <>
                <div className="deck">
                  {upcoming.map((id, i) => <div key={id} className={`deck__back deck__back--${i + 1} bg-${(TEAMS[id] || world.people[id]).accent}`} aria-hidden />)}
                  <AnimatePresence custom={exitDir} initial={false}>
                    <SwipeCard key={currentId} id={currentId} onDecide={act} exitDir={exitDir}>
                      <MatchCard result={current} world={world} persona={persona} saved={state.saved[persona].includes(currentId)} onDetails={() => open({ type: 'compat', id: currentId })} onProfile={() => open({ type: 'profile', id: currentId })} />
                    </SwipeCard>
                  </AnimatePresence>
                </div>
                <div className="actions" role="group" aria-label="Decide on this recommendation">
                  <IconButton icon={RotateCcw} label="Undo last skip (U)" variant="ghost" size="md" className="actions__undo" disabled={!state.lastSkip[persona]} onClick={actions.undo} />
                  <button className="act act--skip" onClick={() => act('skip')}><X aria-hidden /><span>Skip</span></button>
                  <button className="act act--save" onClick={() => act('save')}>{state.saved[persona].includes(currentId) ? <BookmarkCheck aria-hidden /> : <Bookmark aria-hidden />}<span>Save</span></button>
                  <button className="act act--yes" onClick={() => act('interested')}><span>Interested</span><ArrowRight aria-hidden /></button>
                </div>
                <p className="keys" aria-hidden><kbd>←</kbd> skip <kbd>S</kbd> save <kbd>→</kbd> interested <kbd>U</kbd> undo <kbd>D</kbd> details · or drag the card</p>
                <button className="mobile-why" onClick={() => open({ type: 'compat', id: currentId })}>Why this fit? See the full breakdown <ArrowRight aria-hidden /></button>
              </>
            ) : (
              <EmptyState sticker={<StickerStar />} title="You're all caught up!" actions={<>
                <Button icon={SlidersHorizontal} onClick={() => navigate('/match/preferences/edit')}>Edit preferences</Button>
                <Button variant="secondary" icon={List} onClick={() => setView('list')}>Browse all {isLeader ? 'candidates' : 'teams'}</Button>
                <Button variant="ghost-ink" onClick={() => navigate('/match/matches')}>Go to My matches</Button>
              </>}>
                You've seen every recommendation for {COMPETITIONS.bic26.short}. Saved profiles and pending interest are waiting in My matches.
              </EmptyState>
            )}
          </section>

          {current && <Insights key={currentId} result={current} onOpen={() => open({ type: 'compat', id: currentId })} />}
        </div>
      )}
    </div>
  )
}

const Wrap = ({ children }) => <div className="discover discover--center">{children}</div>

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
function Insights({ result, onOpen }) {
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
  const rows = rec.ranked
  if (!rows.length) {
    return <EmptyState sticker={<StickerStar />} title="No matches yet" actions={<Button onClick={() => navigate('/match/preferences/edit')}>Adjust preferences</Button>}>Nobody eligible right now. Try expanding your preferences.</EmptyState>
  }
  return (
    <section className="list" aria-label={isLeader ? 'All eligible candidates' : 'All eligible teams'}>
      <p className="list__meta"><b>{rows.length}</b> eligible · sorted by fit · {rec.excluded.length} hidden by competition rules</p>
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
                <span className="lrow__id"><b>{e.name}</b><small>{e.school} · {e.major}</small>{!isLeader && <Slots filled={e.members.length} capacity={e.capacity} />}</span>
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
