import { useEffect, useRef, useState } from 'react'
import { MotionConfig, AnimatePresence, motion } from 'motion/react'
import { Bell, ChevronDown, FlaskConical, LayoutGrid, RotateCcw, Users, X, Inbox, SlidersHorizontal, Compass, ArrowLeft, Palette, Sun, Moon, Pause, Play } from 'lucide-react'
import { StoreProvider, navigate, useRoute, useStore, useUI, matchesFor } from './state/store.jsx'
import { Avatar, Toasts, Button, cx, Badge, StickerStar, StickerBurst, StickerPiece } from './components/ui.jsx'
import { PEOPLE, PERSONAS, COMPETITIONS } from './data/mock.js'
import CompetitionDetail from './screens/CompetitionDetail.jsx'
import Preferences from './screens/Preferences.jsx'
import Analyzing from './screens/Analyzing.jsx'
import Discover from './screens/Discover.jsx'
import MyMatches from './screens/MyMatches.jsx'
import Connection from './screens/Connection.jsx'
import Kit from './screens/Kit.jsx'
import ModalHost from './screens/ModalHost.jsx'
import Ambient from './components/Ambient.jsx'

export default function App() {
  return (
    <StoreProvider>
      <MotionConfig reducedMotion="user">
        <Shell />
      </MotionConfig>
    </StoreProvider>
  )
}

function Shell() {
  const path = useRoute()
  const { toasts, dismissToast } = useUI()
  useEffect(() => { window.scrollTo({ top: 0 }) }, [path])
  usePressPop()
  const inMatch = path.startsWith('/match')
  let screen
  if (path === '/match/preferences') screen = <Preferences />
  else if (path === '/match/preferences/edit') screen = <Preferences edit />
  else if (path === '/match/analyzing') screen = <Analyzing />
  else if (path.startsWith('/match/discover')) screen = <Discover />
  else if (path.startsWith('/match/matches')) screen = <MyMatches tab={path.split('/')[3] || 'matched'} />
  else if (path.startsWith('/match/connect/')) screen = <Connection id={decodeURIComponent(path.split('/')[3])} />
  else if (path === '/kit') screen = <Kit />
  else screen = <CompetitionDetail />

  const bare = path === '/match/analyzing'
  return (
    <div className="app">
      <Ambient />
      <a href="#main" className="skip-link" onClick={(e) => { e.preventDefault(); document.getElementById('main')?.focus() }}>Skip to content</a>
      <TopNav path={path} />
      {inMatch && !bare ? (
        <div className="match-shell">
          <MatchSidebar path={path} />
          <main id="main" tabIndex={-1} className="match-main">{screen}</main>
          <MobileTabs path={path} />
        </div>
      ) : (
        <main id="main" tabIndex={-1}>{screen}</main>
      )}
      <ModalHost />
      <DemoPanel />
      <Toasts toasts={toasts} onDismiss={dismissToast} />
    </div>
  )
}

/* ---------------- Hustlyspace top navigation (existing product chrome) ---------------- */
function TopNav({ path }) {
  const { state } = useStore()
  const { toast } = useUI()
  const me = PEOPLE[state.persona]
  const inMatch = path.startsWith('/match')
  return (
    <header className="topnav">
      <div className="topnav__in">
        <a href="#/" className="wordmark" aria-label="Hustlyspace home">hustlyspace<span>.</span></a>
        <nav className="topnav__links" aria-label="Primary">
          <a href="#/" className={cx('topnav__link topnav__link--home', !inMatch && path !== '/kit' && 'is-on')}>Competitions</a>
          <a href="#/match/discover" className={cx('topnav__link', inMatch && 'is-on')}><span className="lbl-long">Find teammates</span><span className="lbl-short">Teammates</span> <span className="topnav__new">New</span></a>
          <button type="button" className="topnav__link topnav__link--muted" onClick={() => toast('Projects is an existing Hustlyspace page — not part of this prototype.')}>Projects</button>
        </nav>
        <div className="topnav__right">
          <ThemeSwitch />
          <button type="button" className="ibtn ibtn--ghost ibtn--sm" aria-label="Notifications" onClick={() => toast('Match notifications appear here and in My matches.')}><Bell aria-hidden /></button>
          <span className="topnav__me" title={`Signed in as ${me.name} (demo persona)`}>
            <Avatar id={me.id} size="sm" />
            <span className="topnav__name">{me.name}</span>
          </span>
        </div>
      </div>
    </header>
  )
}

/* ---------------- Click "pop" on buttons (purely visual) ---------------- */
const POP_TARGETS = '.btn, .act, .ibtn, .role, .tile, .seg__opt, .theme-switch, .sidebar__item, .mtabs__item, .fbbtn, .fblink__open'
function usePressPop() {
  useEffect(() => {
    if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return
    const onClick = (e) => {
      const el = e.target.closest?.(POP_TARGETS)
      if (!el || el.disabled) return
      // The ring is its own overlay, so a re-render of the button can't cut it short
      const r = el.getBoundingClientRect()
      const cs = getComputedStyle(el)
      const ring = document.createElement('span')
      ring.className = 'pop-ring' + (el.matches('.btn--primary, .act--yes') ? ' pop-ring--ink' : '')
      Object.assign(ring.style, { left: `${r.left}px`, top: `${r.top}px`, width: `${r.width}px`, height: `${r.height}px`, borderRadius: cs.borderRadius })
      document.body.appendChild(ring)
      setTimeout(() => ring.remove(), 560)
      // A small bounce on the main actions
      if (el.matches('.btn--primary, .act--yes')) {
        el.classList.remove('is-pop'); void el.offsetWidth; el.classList.add('is-pop')
        clearTimeout(el._popT); el._popT = setTimeout(() => el.classList.remove('is-pop'), 450)
      }
    }
    document.addEventListener('click', onClick, true)
    return () => document.removeEventListener('click', onClick, true)
  }, [])
}

/* ---------------- Background theme (dark ink board / white board) ---------------- */
const THEME_KEY = 'hustly-match/theme'
function readTheme() {
  try { return localStorage.getItem(THEME_KEY) === 'light' ? 'light' : 'dark' } catch { return 'dark' }
}
function useBoardTheme() {
  const [theme, setTheme] = useState(readTheme)
  useEffect(() => {
    const root = document.documentElement
    if (theme === 'light') root.dataset.board = 'light'
    else delete root.dataset.board
    document.querySelector('meta[name="theme-color"]')?.setAttribute('content', theme === 'light' ? '#fbeee6' : '#121212')
    try { localStorage.setItem(THEME_KEY, theme) } catch { /* storage unavailable */ }
  }, [theme])
  return [theme, () => setTheme((t) => (t === 'light' ? 'dark' : 'light'))]
}

function ThemeSwitch() {
  const [theme, toggle] = useBoardTheme()
  const light = theme === 'light'
  return (
    <button type="button" role="switch" aria-checked={light} className="theme-switch" onClick={toggle}
      aria-label="White background" title={light ? 'Switch to dark background' : 'Switch to white background'}>
      <span className={cx('theme-switch__opt', !light && 'is-on')} aria-hidden><Moon /></span>
      <span className={cx('theme-switch__opt', light && 'is-on')} aria-hidden><Sun /></span>
    </button>
  )
}

/* ---------------- Hustly Match navigation ---------------- */
function useMatchNav() {
  const { state } = useStore()
  const p = state.persona
  const matched = matchesFor(state, p).filter((m) => ['matched', 'connecting', 'invited'].includes(m.status)).length
  return [
    { to: '/match/discover', key: 'discover', label: 'Discover', icon: Compass },
    { to: '/match/matches', key: 'matches', label: 'My matches', icon: Inbox, count: matched || undefined },
    { to: '/match/preferences/edit', key: 'prefs', label: 'Preferences', icon: SlidersHorizontal },
  ]
}

const TIPS = {
  student: [
    { t: 'Keys work too', d: 'Press → for Interested, ← to skip, U to undo.', s: 'star' },
    { t: 'Unknown isn\u2019t low', d: 'Missing info is left out of your score, never counted against you.', s: 'burst' },
    { t: 'A match isn\u2019t joining', d: 'You both confirm before anyone is added to a team.', s: 'piece' },
    { t: 'Not sure yet?', d: 'Save a team and find it later under My matches → Saved.', s: 'star' },
  ],
  leader: [
    { t: 'Keys work too', d: 'Press → for Interested, ← to skip, U to undo.', s: 'star' },
    { t: 'Find your missing piece', d: 'Your Team Gap in Preferences shows the role still uncovered.', s: 'piece' },
    { t: 'Unknown isn\u2019t low', d: 'Missing info is left out of a candidate\u2019s score, never counted against them.', s: 'burst' },
    { t: 'Invite after talking', d: 'A match opens a conversation. You send the invitation when ready.', s: 'star' },
  ],
}

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']
// Whole days from today (local) to a "15 Jan 2027"-style date; null if it can't be read
function daysUntil(dateText) {
  const [d, mon, y] = dateText.split(' ')
  const m = MONTHS.indexOf(mon)
  if (m < 0) return null
  const end = new Date(Number(y), m, Number(d))
  const now = new Date()
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate())
  return Math.round((end - today) / 86400000)
}

function SidebarTips({ leader }) {
  const tips = TIPS[leader ? 'leader' : 'student']
  const [i, setI] = useState(0)
  const [paused, setPaused] = useState(() => !!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches)
  const [hover, setHover] = useState(false)
  useEffect(() => {
    if (paused || hover) return
    const t = setInterval(() => setI((n) => (n + 1) % tips.length), 6000)
    return () => clearInterval(t)
  }, [paused, hover, tips.length])
  const tip = tips[i % tips.length]
  const Sticker = tip.s === 'burst' ? StickerBurst : tip.s === 'piece' ? StickerPiece : StickerStar
  return (
    <section className="stips" aria-label="Tips" onMouseEnter={() => setHover(true)} onMouseLeave={() => setHover(false)}>
      <div className="stips__head">
        <span className="label">Tip {i % tips.length + 1}/{tips.length}</span>
        <button type="button" className="stips__pause" onClick={() => setPaused((v) => !v)} aria-label={paused ? 'Play tips' : 'Pause tips'} title={paused ? 'Play tips' : 'Pause tips'}>
          {paused ? <Play aria-hidden /> : <Pause aria-hidden />}
        </button>
      </div>
      <div className="stips__body">
        <AnimatePresence mode="wait" initial={false}>
          <motion.div key={i} className="stips__tip" initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -10 }} transition={{ duration: 0.28 }}>
            <Sticker className="stips__sticker" />
            <b>{tip.t}</b>
            <p>{tip.d}</p>
          </motion.div>
        </AnimatePresence>
      </div>
      <div className="stips__dots">
        {tips.map((_, n) => (
          <button key={n} type="button" className={cx('stips__dot', n === i % tips.length && 'is-on')} onClick={() => setI(n)} aria-label={`Show tip ${n + 1}`} aria-current={n === i % tips.length || undefined}>
            {n === i % tips.length && !paused && !hover && <i key={i} />}
          </button>
        ))}
      </div>
    </section>
  )
}

function MatchSidebar({ path }) {
  const items = useMatchNav()
  const { state } = useStore()
  const isLeader = state.persona === 'u-quan'
  const q = state.queue[state.persona]
  const total = q ? q.ids.length : 0
  const seen = q ? Math.min(q.pos, total) : 0
  const comp = COMPETITIONS.bic26
  const left = daysUntil(comp.deadline)
  return (
    <aside className="sidebar" aria-label="Hustly Match">
      <a href="#/" className="sidebar__back"><ArrowLeft aria-hidden /> BIC 2026</a>
      <div className="sidebar__brand">
        <span className="sidebar__mark" aria-hidden><i /></span>
        <span>hustly<br />match.</span>
      </div>
      <nav className="sidebar__nav">
        {items.map((it) => {
          const on = path.startsWith(it.to.replace('/edit', ''))
          return (
            <a key={it.to} href={`#${it.to}`} className={cx('sidebar__item', `sidebar__item--${it.key}`, on && 'is-on')} aria-current={on ? 'page' : undefined}>
              <it.icon aria-hidden />
              <span>{it.label}</span>
              {it.count && <span key={it.count} className="sidebar__count" aria-label={`${it.count} active`}>{it.count}</span>}
            </a>
          )
        })}
      </nav>
      <SidebarTips leader={isLeader} />
      <div className="sidebar__ctx">
        <span className="label">Matching as</span>
        <span className="sidebar__ctxval">{isLeader ? 'The Next Wave · recruiting' : 'Looking for a team'}</span>
        <span className="label">{isLeader ? 'Candidates reviewed' : 'Teams reviewed'}</span>
        {total ? (
          <span className="sprog" role="img" aria-label={`${seen} of ${total} reviewed`}>
            <span className="sprog__bar"><i style={{ width: `${(seen / total) * 100}%` }} /></span>
            <span className="sprog__n">{seen}/{total}</span>
          </span>
        ) : <span className="sidebar__ctxval">Not started yet</span>}
        <span className="label">Competition</span>
        <span className="sidebar__ctxval sidebar__ctxval--tight">{comp.name}</span>
        {left !== null && <span className="sdead">
          <span className={cx('sdead__dot', left <= 0 && 'is-off')} aria-hidden />
          {left > 1 ? `Registration closes in ${left} days` : left === 1 ? 'Registration closes tomorrow' : left === 0 ? 'Registration closes today' : 'Registration closed'}
        </span>}
      </div>
    </aside>
  )
}

function MobileTabs({ path }) {
  const items = useMatchNav()
  return (
    <nav className="mtabs" aria-label="Hustly Match">
      {items.map((it) => {
        const on = path.startsWith(it.to.replace('/edit', ''))
        return (
          <a key={it.to} href={`#${it.to}`} className={cx('mtabs__item', on && 'is-on')} aria-current={on ? 'page' : undefined}>
            <span className="mtabs__icon"><it.icon aria-hidden />{it.count && <i className="mtabs__dot">{it.count}</i>}</span>
            <span>{it.label}</span>
          </a>
        )
      })}
    </nav>
  )
}

/* ---------------- Demo controls (prototype only, clearly separated) ---------------- */
function DemoPanel() {
  const { state, dispatch } = useStore()
  const { toast, close } = useUI()
  const [open, setOpen] = useState(false)
  const [confirmReset, setConfirmReset] = useState(false)
  const ref = useRef(null)
  useEffect(() => {
    if (!open) return
    const onKey = (e) => e.key === 'Escape' && setOpen(false)
    const onDown = (e) => { if (ref.current && !ref.current.contains(e.target)) setOpen(false) }
    document.addEventListener('keydown', onKey)
    document.addEventListener('mousedown', onDown)
    return () => { document.removeEventListener('keydown', onKey); document.removeEventListener('mousedown', onDown) }
  }, [open])
  const setPersona = (id) => {
    dispatch({ type: 'persona', id })
    close()
    setOpen(false)
    toast(`Now viewing as ${PEOPLE[id].name}`)
    const path = window.location.hash
    if (path.startsWith('#/match/connect')) navigate('/match/matches')
    else if (path.startsWith('#/match') && !state.prefs[id] && !state.prefsSkipped[id]) navigate('/')
  }
  return (
    <div ref={ref} className={cx('demo', open && 'is-open')}>
      {open && (
        <div className="demo__panel" role="dialog" aria-label="Prototype demo controls">
          <div className="demo__head">
            <span className="label"><FlaskConical aria-hidden /> Prototype controls</span>
            <button className="ibtn ibtn--ghost ibtn--sm" aria-label="Close demo controls" onClick={() => setOpen(false)}><X aria-hidden /></button>
          </div>
          <p className="demo__note">Not part of the product. Use these to see both sides of a match.</p>
          <span className="label">View as</span>
          <div className="demo__personas">
            {Object.values(PERSONAS).map((p) => (
              <button key={p.id} className={cx('demo__persona', state.persona === p.id && 'is-on')} onClick={() => setPersona(p.id)} aria-pressed={state.persona === p.id}>
                <Avatar id={p.id} size="sm" />
                <span><b>{p.short}</b><small>{p.blurb}</small></span>
              </button>
            ))}
          </div>
          <label className="demo__switch">
            <input type="checkbox" checked={state.aiDown} onChange={(e) => { dispatch({ type: 'aiDown', value: e.target.checked }); toast(e.target.checked ? 'AI outage simulated — matching falls back to keyword rules' : 'AI back online') }} />
            <span className="demo__toggle" aria-hidden />
            <span>Simulate AI outage <small>Shows the rule-based fallback (NFR08)</small></span>
          </label>
          <div className="demo__guide">
            <span className="label">Suggested demo path</span>
            <ol>
              <li>As <b>Linh</b>: Find your match → set preferences</li>
              <li><b>Interested</b> in The Next Wave → stays pending</li>
              <li><b>Interested</b> in Team Phoenix → mutual match</li>
              <li>Switch to <b>Quân</b> → Interested in Linh → match</li>
              <li>Connection → invitation → team joined</li>
            </ol>
          </div>
          <div className="demo__row">
            <a className="btn btn--secondary btn--sm" href="#/kit" onClick={() => setOpen(false)}><Palette className="btn__icon" aria-hidden /><span>Design system</span></a>
            {confirmReset ? (
              <Button size="sm" variant="danger" icon={RotateCcw} onClick={() => { dispatch({ type: 'reset' }); setConfirmReset(false); setOpen(false); navigate('/'); toast('Demo reset') }}>Confirm reset</Button>
            ) : (
              <Button size="sm" variant="secondary" icon={RotateCcw} onClick={() => setConfirmReset(true)}>Reset demo</Button>
            )}
          </div>
        </div>
      )}
      <button className="demo__fab" onClick={() => setOpen((o) => !o)} aria-expanded={open}>
        <FlaskConical aria-hidden /><span>Demo</span><Badge tone="neutral" icon={null}>{PERSONAS[state.persona].short}</Badge>
      </button>
    </div>
  )
}
