// ---------------------------------------------------------------------------
// APP STATE — implements the Matching State Diagram (plan §VII):
//   unseen → skipped | interested → pending | matched → connecting → invited → joined
//                                                    ↘ closed / expired / withdrawn
//   saved = an independent bookmark (as the plan recommends).
// Persisted to localStorage so a judge can reload without losing the demo.
// Reciprocal interest from mock profiles is SIMULATED (likesUsers / likesTeams).
// ---------------------------------------------------------------------------
import { createContext, useCallback, useContext, useEffect, useMemo, useReducer, useRef, useState } from 'react'
import { PEOPLE, TEAMS } from '../data/mock.js'
import { buildWorld } from '../engine/matching.js'
import { REMOTE, request, requestFor } from './remote.js'
import { nowOf, selfIdOf, withDeadline, withPairMembers } from './extras.js'

const KEY = 'hustly-match/v1'
const PERSONAS = ['u-linh', 'u-quan']
const blank = () => Object.fromEntries(PERSONAS.map((p) => [p, null]))
const blankObj = () => Object.fromEntries(PERSONAS.map((p) => [p, {}]))
const blankArr = () => Object.fromEntries(PERSONAS.map((p) => [p, []]))

export const initialState = () => ({
  persona: 'u-linh',
  signedIn: false, // simulated sign-in (docs/PROGRESS.md §3): browser-only, never sent to the server
  aiDown: false,
  prefs: blank(),
  prefsSkipped: { 'u-linh': false, 'u-quan': false },
  queue: blank(), // { ids: [], pos: 0 }
  view: { 'u-linh': 'cards', 'u-quan': 'cards' },
  decisions: blankObj(), // profileId → 'skipped' | 'interested' | 'withdrawn' | 'unavailable'
  saved: blankArr(),
  lastSkip: blank(),
  matches: {}, // id → { id, userId, teamId, status, createdAt, checklist, share: { user, team } (each side's own consent to show its Facebook link), log[] }
  members: {}, // teamId → member ids (after joins)
  recruiting: {}, // teamId → bool override
  closedReason: {},
  feedback: {},
  // --- Local-only (docs/PROGRESS.md §6): kept in this browser, never sent to the server,
  // and never overwritten by a server snapshot (the server state has none of these keys).
  clockOffset: 0, // demo "time travel" in ms, so deadlines, reminders and check-ins can be shown
  priority: blankObj(), // persona → profileId → { note, anchor, t } (§3.1, 3 a day)
  extended: {}, // matchId → { user, team }: each side may extend the 72 h deadline once (§3.8)
  blocked: blankObj(), // persona → profileId → reason (§3.15)
  reports: [], // { persona, id, reason, t } (§3.15)
  paused: { 'u-linh': false, 'u-quan': false }, // hide my profile (§3.13)
  filters: blank(), // persona → quick filters (§3.4)
  profile: blank(), // persona → { prompts: [{ q, a }], slots: ['tue-eve'] } (§3.6, §3.10)
  votes: {}, // candidateId → Quân's shortlist vote (§3.12)
  checkin: {}, // persona → { value, t } (§3.14)
  pair: {}, // 'u-linh' → { friendId, t } (§3.11)
  pairJoined: {}, // teamId → friendId, after a pair joins together (§3.11)
})

/** Move `id` to the deck position and step past it (works when filters skipped cards ahead). */
function advance(q, id) {
  if (!q) return q
  const i = q.ids.indexOf(id)
  if (i < q.pos) return q
  const ids = q.ids.filter((x) => x !== id)
  ids.splice(q.pos, 0, id)
  return { ...q, ids, pos: q.pos + 1 }
}
/** Put `id` back as the current card (undo), if it was taken from the deck. */
function putBack(q, id) {
  if (!q) return q
  const i = q.ids.indexOf(id)
  if (i === -1 || i >= q.pos) return q
  const ids = q.ids.filter((x) => x !== id)
  ids.splice(q.pos - 1, 0, id)
  return { ...q, ids, pos: q.pos - 1 }
}

const matchId = (userId, teamId) => `${userId}__${teamId}`
const now = () => Date.now()

export function reducer(state, a) {
  const P = a.persona || state.persona
  switch (a.type) {
    case 'hydrate':
      return a.state
    case 'server': // the backend's state wins; persona, signedIn, queue and view stay in the browser
      return { ...state, ...a.state }
    case 'reset': // wipes the demo data; the person stays signed in or out
      return { ...initialState(), persona: P, signedIn: state.signedIn }
    case 'signIn':
      return { ...state, signedIn: true, persona: a.persona || state.persona }
    case 'signOut':
      return { ...state, signedIn: false }
    case 'persona':
      return { ...state, persona: a.id }
    case 'aiDown':
      return { ...state, aiDown: a.value }
    case 'prefs':
      return {
        ...state,
        prefs: { ...state.prefs, [P]: a.prefs },
        prefsSkipped: { ...state.prefsSkipped, [P]: !!a.skipped },
      }
    case 'queue':
      return { ...state, queue: { ...state.queue, [P]: { ids: a.ids, pos: 0, at: now() } } }
    case 'view':
      return { ...state, view: { ...state.view, [P]: a.view } }
    case 'decide': {
      const q = state.queue[P]
      const decisions = { ...state.decisions, [P]: { ...state.decisions[P], [a.id]: a.decision } }
      let next = { ...state, decisions, queue: q ? { ...state.queue, [P]: advance(q, a.id) } : state.queue }
      next.lastSkip = { ...state.lastSkip, [P]: a.decision === 'skipped' ? a.id : null }
      if (a.decision === 'unavailable' && a.teamId) {
        next.recruiting = { ...state.recruiting, [a.teamId]: false }
        next.closedReason = { ...state.closedReason, [a.teamId]: 'filled' }
      }
      if (a.mutual) {
        const id = matchId(a.mutual.userId, a.mutual.teamId)
        if (!state.matches[id]) {
          next.matches = { ...state.matches, [id]: { id, ...a.mutual, status: 'matched', createdAt: nowOf(state), checklist: {}, share: { user: false, team: false }, log: [{ t: nowOf(state), text: 'Mutual interest confirmed' }] } }
        }
      }
      return next
    }
    case 'undo': {
      const id = state.lastSkip[P]
      const q = state.queue[P]
      if (!id || !q) return state
      const d = { ...state.decisions[P] }
      delete d[id]
      const ids = q.ids.filter((x) => x !== id)
      const pos = Math.max(0, q.pos - 1)
      ids.splice(pos, 0, id)
      return { ...state, decisions: { ...state.decisions, [P]: d }, queue: { ...state.queue, [P]: { ...q, ids, pos } }, lastSkip: { ...state.lastSkip, [P]: null } }
    }
    case 'save': {
      const list = state.saved[P]
      const saved = list.includes(a.id) ? list.filter((x) => x !== a.id) : [...list, a.id]
      let queue = state.queue
      const q = state.queue[P]
      // "Save" from the deck also moves on to the next card (bookmark, no request sent).
      if (a.advance && q) queue = { ...state.queue, [P]: advance(q, a.id) }
      return { ...state, saved: { ...state.saved, [P]: saved }, queue }
    }
    case 'interestFromList': // Interested from Saved / list view: same as decide but doesn't move the deck.
      return reducer(state, { ...a, type: 'decide' })
    case 'undoInterest': { // §3.5: within 5 s, before anything was sent; the card comes back
      const d = { ...state.decisions[P] }
      delete d[a.id]
      const q = state.queue[P]
      const pr = { ...(state.priority[P] || {}) }
      delete pr[a.id]
      return { ...state, decisions: { ...state.decisions, [P]: d }, priority: { ...state.priority, [P]: pr }, queue: q ? { ...state.queue, [P]: putBack(q, a.id) } : state.queue }
    }
    case 'priority': { // §3.1: record it, and if the receiver is the other persona put us next in their deck
      const next = { ...state, priority: { ...state.priority, [P]: { ...(state.priority[P] || {}), [a.id]: { note: a.note || '', anchor: a.anchor || null, t: nowOf(state) } } } }
      const other = P === 'u-quan' ? 'u-linh' : 'u-quan'
      const oq = state.queue[other]
      const me = selfIdOf(P)
      if (a.id === selfIdOf(other) && oq && !state.decisions[other][me]) {
        const ids = oq.ids.filter((x) => x !== me)
        ids.splice(oq.pos, 0, me)
        next.queue = { ...next.queue, [other]: { ...oq, ids } }
      }
      return next
    }
    case 'promote': { // §3.2: show these profiles first
      const q = state.queue[P]
      if (!q) return state
      const front = a.ids.filter((id) => q.ids.indexOf(id) >= q.pos)
      const rest = q.ids.slice(q.pos).filter((id) => !front.includes(id))
      return { ...state, queue: { ...state.queue, [P]: { ...q, ids: [...q.ids.slice(0, q.pos), ...front, ...rest] } } }
    }
    case 'extend': {
      const side = P === 'u-quan' ? 'team' : 'user'
      return { ...state, extended: { ...state.extended, [a.id]: { ...(state.extended[a.id] || {}), [side]: true } } }
    }
    case 'block':
      return { ...state, blocked: { ...state.blocked, [P]: { ...(state.blocked[P] || {}), [a.id]: a.reason || 'hidden' } } }
    case 'unblock': {
      const b = { ...(state.blocked[P] || {}) }
      delete b[a.id]
      return { ...state, blocked: { ...state.blocked, [P]: b } }
    }
    case 'report':
      return { ...state, reports: [...state.reports, { persona: P, id: a.id, reason: a.reason, t: nowOf(state) }] }
    case 'pause':
      return { ...state, paused: { ...state.paused, [P]: !!a.value } }
    case 'filters':
      return { ...state, filters: { ...state.filters, [P]: a.filters } }
    case 'profile':
      return { ...state, profile: { ...state.profile, [P]: { ...(state.profile[P] || {}), ...a.patch } } }
    case 'vote': {
      const votes = { ...state.votes }
      if (votes[a.id] === a.value) delete votes[a.id]
      else votes[a.id] = a.value
      return { ...state, votes }
    }
    case 'checkin':
      return { ...state, checkin: { ...state.checkin, [P]: { value: a.value, t: nowOf(state) } } }
    case 'pair':
      return { ...state, pair: a.friendId ? { ...state.pair, 'u-linh': { friendId: a.friendId, t: nowOf(state) } } : {} }
    case 'clock':
      return { ...state, clockOffset: a.reset ? 0 : (state.clockOffset || 0) + a.add }
    case 'withdraw':
      return { ...state, decisions: { ...state.decisions, [P]: { ...state.decisions[P], [a.id]: 'withdrawn' } } }
    case 'matchStatus': {
      const m = state.matches[a.id]
      return { ...state, matches: { ...state.matches, [a.id]: { ...m, status: a.status, log: [...m.log, { t: nowOf(state), text: a.log || a.status }] } } }
    }
    case 'matchPatch': {
      const m = state.matches[a.id]
      return { ...state, matches: { ...state.matches, [a.id]: { ...m, ...a.patch } } }
    }
    case 'join': {
      // AD05: re-check competition + slot before adding the member (BR08).
      const m = state.matches[a.id]
      const team = TEAMS[m.teamId]
      const members = withPairMembers(state).members[m.teamId] || team.members
      // §3.11: a pair joins together, so it needs two free slots
      const friend = m.userId === 'u-linh' ? state.pair?.['u-linh']?.friendId : null
      const need = friend ? 2 : 1
      if (members.length + need > team.capacity) {
        return reducer(state, { type: 'matchStatus', id: a.id, status: 'expired', log: friend ? `${team.name} no longer has room for both of you` : 'Team became full before joining' })
      }
      const newMembers = [...members, m.userId, ...(friend ? [friend] : [])]
      const full = newMembers.length >= team.capacity
      const matches = { ...state.matches }
      matches[a.id] = { ...m, status: 'joined', log: [...m.log, { t: nowOf(state), text: friend ? `Joined ${team.name} together with ${PEOPLE[friend].name}` : `Joined ${team.name}` }] }
      for (const other of Object.values(matches)) {
        if (other.id === a.id || ['joined', 'closed', 'expired'].includes(other.status)) continue
        if (full && other.teamId === m.teamId) matches[other.id] = { ...other, status: 'expired', log: [...other.log, { t: nowOf(state), text: `${team.name} is now full` }] }
        if (other.userId === m.userId) matches[other.id] = { ...other, status: 'expired', log: [...other.log, { t: nowOf(state), text: `${PEOPLE[m.userId].name} joined another team` }] }
      }
      return {
        ...state,
        matches,
        members: { ...state.members, [m.teamId]: friend ? newMembers.filter((x) => x !== friend) : newMembers },
        pairJoined: friend ? { ...state.pairJoined, [m.teamId]: friend } : state.pairJoined,
        recruiting: full ? { ...state.recruiting, [m.teamId]: false } : state.recruiting,
        closedReason: full ? { ...state.closedReason, [m.teamId]: 'full' } : state.closedReason,
      }
    }
    case 'feedback':
      return { ...state, feedback: { ...state.feedback, [`${P}:${a.id}`]: a.value } }
    default:
      return state
  }
}

// --- Contexts -----------------------------------------------------------------
const StoreCtx = createContext(null)
const UICtx = createContext(null)

function load() {
  try {
    const raw = localStorage.getItem(KEY)
    if (!raw) return initialState()
    return { ...initialState(), ...JSON.parse(raw) }
  } catch {
    return initialState()
  }
}

export function StoreProvider({ children }) {
  const [state, localDispatch] = useReducer(reducer, undefined, load)
  useEffect(() => {
    try { localStorage.setItem(KEY, JSON.stringify(state)) } catch { /* private mode */ }
  }, [state])
  const stateRef = useRef(state)
  stateRef.current = state
  const toastRef = useRef(null)

  // Server mode: requests go out one at a time, in click order. The server's state is applied
  // only when nothing else is waiting, so an older reply never undoes a newer local change.
  const chain = useRef(Promise.resolve())
  const pending = useRef(0)
  const call = useCallback((path, opts = {}) => {
    const persona = opts.persona || stateRef.current.persona
    pending.current += 1
    const run = chain.current.then(() => request(path, { ...opts, persona }))
    chain.current = run.catch(() => {})
    return run
      .then((data) => {
        pending.current -= 1
        if (data?.state && pending.current === 0) localDispatch({ type: 'server', state: data.state })
        return data
      })
      .catch((err) => {
        pending.current -= 1
        toastRef.current?.(err.status === 0 ? 'Matching server unreachable — changes not saved' : `Server: ${err.message}`, { tone: 'danger' })
        refresh()
        throw err
      })
  }, []) // eslint-disable-line react-hooks/exhaustive-deps
  const refresh = useCallback(() => {
    if (!REMOTE || pending.current) return
    request('/api/state', { persona: stateRef.current.persona })
      .then((s) => { if (!pending.current) localDispatch({ type: 'server', state: s }) })
      .catch(() => {})
  }, [])
  const dispatch = useCallback((a) => {
    localDispatch(a)
    if (!REMOTE || a.local) return
    const req = requestFor(a, stateRef.current.persona)
    if (req) call(req[0], { ...req[1], persona: a.persona || stateRef.current.persona }).catch(() => {})
  }, [call])
  useEffect(() => {
    if (!REMOTE) return
    refresh()
    window.addEventListener('focus', refresh)
    return () => window.removeEventListener('focus', refresh)
  }, [refresh])
  const world = useMemo(() => buildWorld(withPairMembers(state)), [state])

  // Ephemeral UI (not persisted): open overlays + toasts.
  const [ui, setUI] = useState({ modal: null })
  const [toasts, setToasts] = useState([])
  const tid = useRef(0)
  const toast = useCallback((text, opts = {}) => {
    const id = ++tid.current
    setToasts((t) => [...t.slice(-2), { id, text, ...opts }])
    setTimeout(() => setToasts((t) => t.filter((x) => x.id !== id)), opts.duration || 3600)
  }, [])
  const dismissToast = useCallback((id) => setToasts((t) => t.filter((x) => x.id !== id)), [])
  const open = useCallback((modal) => setUI((u) => ({ ...u, modal })), [])
  const close = useCallback(() => setUI((u) => ({ ...u, modal: null })), [])

  toastRef.current = toast
  const storeValue = useMemo(() => ({ state, dispatch, world, call, remote: REMOTE }), [state, dispatch, world, call])
  const uiValue = useMemo(() => ({ ui, open, close, toast, toasts, dismissToast }), [ui, open, close, toast, toasts, dismissToast])
  return (
    <StoreCtx.Provider value={storeValue}>
      <UICtx.Provider value={uiValue}>{children}</UICtx.Provider>
    </StoreCtx.Provider>
  )
}

export const useStore = () => useContext(StoreCtx)
export const useUI = () => useContext(UICtx)

// --- Derived helpers -----------------------------------------------------------
/** Is the other side already interested? (simulated for mock profiles, real for the two personas) */
export function reciprocal(state, persona, profileId) {
  if (persona === 'u-linh') {
    const team = TEAMS[profileId]
    if (team.likesUsers?.includes('u-linh')) return { simulated: true }
    if (profileId === 't-nextwave' && state.decisions['u-quan']['u-linh'] === 'interested') return { simulated: false }
    return null
  }
  const person = PEOPLE[profileId]
  if (person.likesTeams?.includes('t-nextwave')) return { simulated: true }
  if (profileId === 'u-linh' && state.decisions['u-linh']['t-nextwave'] === 'interested') return { simulated: false }
  return null
}

export const pairOf = (persona, profileId) => (persona === 'u-quan' ? { userId: profileId, teamId: 't-nextwave' } : { userId: 'u-linh', teamId: profileId })
export const matchKey = (persona, profileId) => {
  const { userId, teamId } = pairOf(persona, profileId)
  return matchId(userId, teamId)
}

/** Matches visible to the current persona (an unstarted match past 72 h reads as expired, §3.8). */
export function matchesFor(state, persona) {
  const now = nowOf(state)
  return Object.values(state.matches)
    .filter((m) => (persona === 'u-quan' ? m.teamId === 't-nextwave' : m.userId === 'u-linh'))
    .map((m) => withDeadline(m, state, now))
    .sort((a, b) => b.createdAt - a.createdAt)
}
/** One match as the UI should see it. */
export const matchView = (state, id) => (state.matches[id] ? withDeadline(state.matches[id], state) : null)

export const otherSideId = (persona, m) => (persona === 'u-quan' ? m.userId : m.teamId)

// --- Tiny hash router ------------------------------------------------------------
export function useRoute() {
  const get = () => (window.location.hash.replace(/^#/, '') || '/')
  const [path, setPath] = useState(get)
  useEffect(() => {
    const on = () => setPath(get())
    window.addEventListener('hashchange', on)
    return () => window.removeEventListener('hashchange', on)
  }, [])
  return path
}
export const navigate = (path) => {
  if (window.location.hash !== `#${path}`) window.location.hash = path
}
