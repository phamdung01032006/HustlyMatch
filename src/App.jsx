import { useEffect, useRef, useState } from 'react'
import { MotionConfig, AnimatePresence, motion } from 'motion/react'
import { Bell, ChevronDown, FlaskConical, LogOut, UserPlus, RotateCcw, X, Inbox, SlidersHorizontal, Compass, ArrowLeft, Palette, Sun, Moon, Pause, Play, Home as HomeIcon, Search, CircleUser, EyeOff, Eye, Users, FastForward, BellRing } from 'lucide-react'
import { StoreProvider, navigate, useRoute, useStore, useUI, matchesFor } from './state/store.jsx'
import { useAccount, useStartFind } from './state/actions.js'
import { ago, daysUntil, guardRedirect, routeOf } from './state/nav.js'
import { DAY, isHiddenFor, isPaused, nowOf, nudgesFor } from './state/extras.js'
import { Avatar, Toasts, Button, cx, Badge, StickerStar, StickerBurst, StickerPiece } from './components/ui.jsx'
import { PEOPLE, PERSONAS, COMPETITIONS, TEAMS } from './data/mock.js'
import CompetitionDetail from './screens/CompetitionDetail.jsx'
import Preferences from './screens/Preferences.jsx'
import Analyzing from './screens/Analyzing.jsx'
import Discover from './screens/Discover.jsx'
import MyMatches from './screens/MyMatches.jsx'
import Connection from './screens/Connection.jsx'
import Kit from './screens/Kit.jsx'
import Login from './screens/Login.jsx'
import Signup from './screens/Signup.jsx'
import Home from './screens/Home.jsx'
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
  const full = useRoute()
  const path = routeOf(full)
  const { state } = useStore()
  const { toasts, dismissToast } = useUI()
  // Not signed in: guarded pages go to #/login?next=… ; a first visit with no hash opens the sign-in page
  const redirect = guardRedirect(full, state.signedIn)
  useEffect(() => { if (redirect) window.location.replace(`#${redirect}`) }, [redirect])
  useEffect(() => { if (!window.location.hash && !state.signedIn) window.location.replace('#/login') }, []) // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { window.scrollTo({ top: 0 }) }, [path])
  usePressPop()
  const inMatch = path.startsWith('/match') && !redirect
  let screen
  if (redirect) screen = null
  else if (path === '/login') screen = <Login full={full} />
  else if (path === '/signup') screen = <Signup />
  else if (path === '/home') screen = <Home />
  else if (path === '/match/preferences') screen = <Preferences />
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
        <>
          <main id="main" tabIndex={-1}>{screen}</main>
          {path === '/home' && !redirect && <MobileTabs path={path} />}
        </>
      )}
      <ModalHost />
      <DemoPanel />
      <Toasts toasts={toasts} onDismiss={dismissToast} />
    </div>
  )
}

/* ---------------- Hustlyspace top navigation (existing product chrome) ---------------- */
/** Close a popover on Escape or a click outside it. */
function useDismiss(ref, open, close) {
  useEffect(() => {
    if (!open) return
    const onKey = (e) => e.key === 'Escape' && close()
    const onDown = (e) => { if (ref.current && !ref.current.contains(e.target)) close() }
    document.addEventListener('keydown', onKey)
    document.addEventListener('mousedown', onDown)
    return () => { document.removeEventListener('keydown', onKey); document.removeEventListener('mousedown', onDown) }
  }, [open]) // eslint-disable-line react-hooks/exhaustive-deps
}

function TopNav({ path }) {
  const { state } = useStore()
  const { toast } = useUI()
  const startFind = useStartFind()
  const signedIn = state.signedIn
  const inMatch = path.startsWith('/match')
  const home = signedIn ? '/home' : '/'
  return (
    <header className="topnav">
      <div className="topnav__in">
        <a href={`#${home}`} className="wordmark" aria-label="Hustlyspace home">hustlyspace<span>.</span></a>
        <nav className="topnav__links" aria-label="Primary">
          {signedIn
            ? <a href="#/home" className={cx('topnav__link topnav__link--home', path === '/home' && 'is-on')}>Home</a>
            : <a href="#/" className={cx('topnav__link topnav__link--home', path === '/' && 'is-on')}>Competitions</a>}
          <button type="button" className={cx('topnav__link', inMatch && signedIn && 'is-on')} onClick={startFind}><span className="lbl-long">Find teammates</span><span className="lbl-short">Teammates</span> <span className="topnav__new">New</span></button>
          <button type="button" className="topnav__link topnav__link--muted" onClick={() => toast('Projects is an existing Hustlyspace page — not part of this prototype.')}>Projects</button>
        </nav>
        <div className="topnav__right">
          <ThemeSwitch />
          {signedIn ? (
            <>
              <BellMenu />
              <AccountMenu />
            </>
          ) : (
            <>
              <a className="btn btn--secondary btn--sm" href="#/login">Sign in</a>
              <a className="btn btn--primary btn--sm topnav__signup" href="#/signup">Sign up</a>
            </>
          )}
        </div>
      </div>
    </header>
  )
}

function AccountMenu() {
  const { state } = useStore()
  const { signOut } = useAccount()
  const [open, setOpen] = useState(false)
  const ref = useRef(null)
  useDismiss(ref, open, () => setOpen(false))
  const me = PEOPLE[state.persona]
  return (
    <div ref={ref} className="pop">
      <button type="button" className="topnav__me" aria-haspopup="menu" aria-expanded={open} onClick={() => setOpen((o) => !o)} title={`Signed in as ${me.name} (demo)`}>
        <Avatar id={me.id} size="sm" />
        <span className="topnav__name">{me.name.split(' ').slice(-1)[0]}</span>
        <ChevronDown className="topnav__chev" aria-hidden />
      </button>
      {open && (
        <div className="pop__panel" role="menu" aria-label="Account">
          <div className="pop__who"><Avatar id={me.id} size="md" /><span><b>{me.name}</b><small>Demo account</small></span></div>
          <a className="pop__item" role="menuitem" href="#/match/preferences/edit" onClick={() => setOpen(false)}><SlidersHorizontal aria-hidden /> Preferences & free time</a>
          <ProfileMenuItems onDone={() => setOpen(false)} />
          <button type="button" role="menuitem" className="pop__item" onClick={() => { setOpen(false); signOut() }}><LogOut aria-hidden /> Sign out</button>
        </div>
      )}
    </div>
  )
}

/** Pause my profile (§3.13) and, for students, find a team as a pair (§3.11). */
function ProfileMenuItems({ onDone }) {
  const { state, dispatch } = useStore()
  const { open, toast } = useUI()
  const paused = isPaused(state, state.persona)
  return (
    <>
      <button type="button" role="menuitem" className="pop__item" onClick={() => { onDone(); dispatch({ type: 'pause', value: !paused }); toast(paused ? 'Your profile shows in recommendations again.' : 'Profile paused. Nobody sees you in recommendations.') }}>
        {paused ? <Eye aria-hidden /> : <EyeOff aria-hidden />} {paused ? 'Show my profile again' : 'Pause my profile'}
      </button>
      {state.persona === 'u-linh' && <button type="button" role="menuitem" className="pop__item" onClick={() => { onDone(); open({ type: 'pair' }) }}><Users aria-hidden /> {state.pair?.['u-linh'] ? 'Pair settings' : 'Find with a friend'}</button>}
    </>
  )
}

function BellMenu() {
  const { state, world } = useStore()
  const [open, setOpen] = useState(false)
  const ref = useRef(null)
  useDismiss(ref, open, () => setOpen(false))
  const mine = matchesFor(state, state.persona)
  const events = mine
    .flatMap((m) => m.log.map((l) => ({ ...l, m })))
    .sort((a, b) => b.t - a.t)
    .slice(0, 8)
  const q = state.queue[state.persona]
  const unseen = q ? q.ids.slice(q.pos).filter((id) => !state.decisions[state.persona][id] && !isHiddenFor(state, state.persona, id)).length : null
  const nudges = nudgesFor({ state, persona: state.persona, world, matches: mine, unseen }) // §3.9
  const now = nowOf(state)
  return (
    <div ref={ref} className="pop pop--bell">
      <button type="button" className="ibtn ibtn--ghost ibtn--sm" aria-label={`Notifications${nudges.length ? `, ${nudges.length} reminders` : ''}`} aria-haspopup="true" aria-expanded={open} onClick={() => setOpen((o) => !o)}><Bell aria-hidden />{(events.length > 0 || nudges.length > 0) && <i className="pop__dot" aria-hidden />}</button>
      {open && (
        <div className="pop__panel pop__panel--wide" role="region" aria-label="Recent match events">
          {nudges.length > 0 && (
            <>
              <span className="label">Reminders</span>
              <ul className="pop__list">
                {nudges.map((n) => (
                  <li key={n.key}>
                    <a className={cx('pop__ev pop__ev--nudge', `is-${n.tone}`)} href={`#${n.to}`} onClick={() => setOpen(false)}>
                      <BellRing aria-hidden /><span>{n.text}</span>
                    </a>
                  </li>
                ))}
              </ul>
            </>
          )}
          <span className="label">Recent match events</span>
          {events.length ? (
            <ul className="pop__list">
              {events.map((e, i) => {
                const other = state.persona === 'u-quan' ? PEOPLE[e.m.userId].name : TEAMS[e.m.teamId].name
                return (
                  <li key={`${e.m.id}-${i}`}>
                    <a className="pop__ev" href={`#/match/connect/${encodeURIComponent(e.m.id)}`} onClick={() => setOpen(false)}>
                      <b>{other}</b><span>{e.text}</span><small>{ago(e.t, now)}</small>
                    </a>
                  </li>
                )
              })}
            </ul>
          ) : <p className="pop__empty">Nothing yet. Match events show up here once someone matches with you.</p>}
        </div>
      )}
    </div>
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

const Tab = ({ on, icon: Icon, label, count, ...rest }) => {
  const Tag = rest.href ? 'a' : 'button'
  return (
    <Tag className={cx('mtabs__item', on && 'is-on')} aria-current={on ? 'page' : undefined} type={rest.href ? undefined : 'button'} {...rest}>
      <span className="mtabs__icon"><Icon aria-hidden />{count ? <i className="mtabs__dot" aria-label={`${count} active`}>{count}</i> : null}</span>
      <span>{label}</span>
    </Tag>
  )
}

function MobileTabs({ path }) {
  const { state } = useStore()
  const startFind = useStartFind()
  const { signOut } = useAccount()
  const [me, setMe] = useState(false)
  const ref = useRef(null)
  useDismiss(ref, me, () => setMe(false))
  const live = matchesFor(state, state.persona).filter((m) => ['matched', 'connecting', 'invited'].includes(m.status)).length
  const finding = /^\/match\/(discover|preferences$|analyzing)/.test(path)
  const person = PEOPLE[state.persona]
  return (
    <nav className="mtabs" aria-label="Hustly Match">
      <Tab href="#/home" on={path === '/home'} icon={HomeIcon} label="Home" />
      <Tab on={finding} icon={Search} label="Find" onClick={startFind} />
      <Tab href="#/match/matches" on={path.startsWith('/match/matches') || path.startsWith('/match/connect')} icon={Inbox} label="Matches" count={live} />
      <div ref={ref} className="mtabs__me">
        <Tab on={me} icon={CircleUser} label="Me" aria-haspopup="true" aria-expanded={me} onClick={() => setMe((o) => !o)} />
        {me && (
          <div className="pop__panel pop__panel--up" role="menu" aria-label="Me">
            <div className="pop__who"><Avatar id={person.id} size="md" /><span><b>{person.name}</b><small>Demo account</small></span></div>
            <a className="pop__item" role="menuitem" href="#/match/preferences/edit" onClick={() => setMe(false)}><SlidersHorizontal aria-hidden /> Preferences & free time</a>
            <ProfileMenuItems onDone={() => setMe(false)} />
            <button type="button" className="pop__item" role="menuitem" onClick={() => { setMe(false); signOut() }}><LogOut aria-hidden /> Sign out</button>
          </div>
        )}
      </div>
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
  const { signOut, signUp } = useAccount()
  const setPersona = (id) => {
    dispatch({ type: 'persona', id })
    close()
    setOpen(false)
    toast(`Now viewing as ${PEOPLE[id].name}`)
    if (state.signedIn) { navigate('/home'); return }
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
          <div className="demo__time">
            <span className="label"><FastForward aria-hidden /> Time travel{state.clockOffset ? ` · +${Math.round(state.clockOffset / DAY)} d` : ''}</span>
            <small>Shows match deadlines (72 h), reminders and the 7-day check-in.</small>
            <div className="demo__row">
              <Button size="sm" variant="secondary" onClick={() => { dispatch({ type: 'clock', add: DAY }); toast('Demo clock: +1 day') }}>+1 day</Button>
              <Button size="sm" variant="secondary" onClick={() => { dispatch({ type: 'clock', add: 7 * DAY }); toast('Demo clock: +7 days') }}>+7 days</Button>
              {state.clockOffset > 0 && <Button size="sm" variant="ghost" onClick={() => { dispatch({ type: 'clock', reset: true }); toast('Demo clock back to now') }}>Back to now</Button>}
            </div>
          </div>
          <div className="demo__guide">
            <span className="label">Suggested demo path</span>
            <ol>
              <li>Sign in as <b>Linh</b> (or sign up) → Home</li>
              <li><b>Find</b> → pick "looking for a team" → set preferences</li>
              <li><b>Interested</b> in The Next Wave → stays pending</li>
              <li><b>Interested</b> in Team Phoenix → mutual match</li>
              <li>Switch to <b>Quân</b> → Home → Interested in Linh → match</li>
              <li>Connection → invitation → team joined</li>
            </ol>
          </div>
          <div className="demo__row">
            {state.signedIn && <Button size="sm" variant="secondary" icon={LogOut} onClick={() => { setOpen(false); signOut() }}>Sign out</Button>}
            <Button size="sm" variant="secondary" icon={UserPlus} onClick={() => { setOpen(false); signUp() }}>View as a new sign-up</Button>
          </div>
          <div className="demo__row">
            <a className="btn btn--secondary btn--sm" href="#/kit" onClick={() => setOpen(false)}><Palette className="btn__icon" aria-hidden /><span>Design system</span></a>
            {confirmReset ? (
              <Button size="sm" variant="danger" icon={RotateCcw} onClick={() => { dispatch({ type: 'reset' }); setConfirmReset(false); setOpen(false); navigate(state.signedIn ? '/home' : '/login'); toast('Demo reset') }}>Confirm reset</Button>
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
