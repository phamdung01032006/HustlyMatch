// Interaction logic shared by cards, list rows, profile modal and My Matches.
// Follows AD04: validate availability → save interest → check reciprocal → match.
import { useCallback } from 'react'
import { TEAMS, PEOPLE } from '../data/mock.js'
import { given } from '../engine/matching.js'
import { matchKey, navigate, pairOf, reciprocal, useStore, useUI } from './store.jsx'
import { afterSignIn } from './nav.js'
import { UNDO_MS, priorityLeft, PRIORITY_PER_DAY } from './extras.js'

// Interests held back for the 5-second undo (§3.5), keyed by persona:profileId. Module level so
// a send still happens if the screen changes during those seconds.
const held = new Map()

export function nameOf(persona, id) {
  return persona === 'u-quan' ? given(PEOPLE[id]) : TEAMS[id].name
}

export function useMatchActions() {
  const { state, dispatch, world, call, remote } = useStore()
  const { open, toast } = useUI()
  const persona = state.persona

  const stillAvailable = useCallback((id) => {
    if (persona === 'u-quan') {
      const team = world.teams['t-nextwave']
      if (team.members.length >= team.capacity || !team.recruiting) return { ok: false, reason: 'teamFull' }
      if (world.teamOf[id]) return { ok: false, reason: 'candidateTaken' }
      return { ok: true }
    }
    const t = world.teams[id]
    if (world.teamOf['u-linh']) return { ok: false, reason: 'youJoined' }
    if (!t.recruiting || t.members.length >= t.capacity) return { ok: false, reason: 'full' }
    return { ok: true }
  }, [persona, world])

  // Pending interest (no match yet): offer "Undo" for 5 s. In server mode the request waits until then.
  const sentToast = useCallback((id, priority, onUndo) => {
    const text = priority ? `Priority interest sent to ${nameOf(persona, id)}, with your note.` : `Interest sent to ${nameOf(persona, id)}. You'll match if they're interested too.`
    const short = `${priority ? 'Priority interest' : 'Interest'} sent to ${nameOf(persona, id)}`
    toast(text, { short, tone: 'info', duration: UNDO_MS, action: { label: 'Undo', run: onUndo } })
  }, [persona, toast])

  const interested = useCallback(async (id, opts = {}) => {
    const priority = opts.priority || null
    if (priority) {
      if (priorityLeft(state, persona) <= 0) { toast(`You've used today's ${PRIORITY_PER_DAY} priority interests. They come back tomorrow.`, { tone: 'warning' }); return 'limit' }
      dispatch({ type: 'priority', id, note: priority.note, anchor: priority.anchor })
    }
    const undo = () => {
      const key = `${persona}:${id}`
      if (held.has(key)) { clearTimeout(held.get(key)); held.delete(key) }
      dispatch({ type: 'undoInterest', id })
      toast(`Interest in ${nameOf(persona, id)} undone. Nothing was sent.`)
    }
    if (remote) {
      // The server checks availability and reciprocal interest (AD04) and creates the match.
      // Move on at once (the card flies off now); the reply then corrects the outcome if needed.
      dispatch({ type: 'decide', id, decision: 'interested', local: true })
      const send = async () => {
        let r
        try { r = await call('/api/decisions', { method: 'POST', body: { profileId: id, decision: 'interested' } }) } catch { return 'error' }
        if (r.result === 'unavailable') {
          dispatch({ type: 'decide', id, decision: 'unavailable', local: true })
          open({ type: 'unavailable', id, reason: r.reason || undefined })
          return 'unavailable'
        }
        if (r.result === 'matched') { setTimeout(() => open({ type: 'match', matchId: r.matchId, simulated: r.simulated }), 260); return 'matched' }
        return 'pending'
      }
      // Same data on both sides, so the browser can tell whether this will be a match. A match or a
      // team that just filled is answered at once; a plain pending interest waits 5 s for "Undo".
      const instant = !!reciprocal(state, persona, id) || (persona === 'u-linh' && TEAMS[id]?.fillsOnInterest && state.recruiting[id] === undefined)
      if (instant) return send()
      const key = `${persona}:${id}`
      held.set(key, setTimeout(() => { held.delete(key); send() }, UNDO_MS))
      sentToast(id, priority, undo)
      return 'pending'
    }
    // Demo scenario: Byte Brigade's last slot is taken a moment before you act.
    if (persona === 'u-linh' && TEAMS[id]?.fillsOnInterest && state.recruiting[id] === undefined) {
      dispatch({ type: 'decide', id, decision: 'unavailable', teamId: id })
      open({ type: 'unavailable', id })
      return 'unavailable'
    }
    const check = stillAvailable(id)
    if (!check.ok) {
      dispatch({ type: 'decide', id, decision: 'unavailable' })
      open({ type: 'unavailable', id, reason: check.reason })
      return 'unavailable'
    }
    const rec = reciprocal(state, persona, id)
    const mutual = rec ? pairOf(persona, id) : null
    dispatch({ type: 'decide', id, decision: 'interested', mutual })
    if (mutual) {
      setTimeout(() => open({ type: 'match', matchId: matchKey(persona, id), simulated: rec.simulated }), 260)
      return 'matched'
    }
    sentToast(id, priority, undo)
    return 'pending'
  }, [persona, state, dispatch, open, toast, stillAvailable, remote, call, sentToast])

  const skip = useCallback((id) => {
    dispatch({ type: 'decide', id, decision: 'skipped' })
    toast(`Skipped ${nameOf(persona, id)}`, { action: { label: 'Undo', run: () => dispatch({ type: 'undo' }) } })
  }, [persona, dispatch, toast])

  const save = useCallback((id, advance = false) => {
    const was = state.saved[persona].includes(id)
    dispatch({ type: 'save', id, advance })
    toast(was ? `Removed ${nameOf(persona, id)} from saved` : `Saved ${nameOf(persona, id)} — no request sent`, { short: was ? undefined : `Saved ${nameOf(persona, id)}`, tone: was ? undefined : 'success' })
  }, [persona, state.saved, dispatch, toast])

  const withdraw = useCallback((id) => {
    dispatch({ type: 'withdraw', id })
    toast(`Interest in ${nameOf(persona, id)} withdrawn`)
  }, [persona, dispatch, toast])

  /** §3.15: never show this profile again (both ways). Pending interest is withdrawn too. */
  const block = useCallback((id, reason) => {
    if (state.decisions[persona][id] === 'interested') dispatch({ type: 'withdraw', id })
    dispatch({ type: 'block', id, reason: reason || 'hidden' })
    if (reason) dispatch({ type: 'report', id, reason })
    toast(reason ? `Reported ${nameOf(persona, id)}. The Hustlyspace team reviews reports (demo). You won't see them again.` : `You won't see ${nameOf(persona, id)} again.`, {
      action: { label: 'Undo', run: () => dispatch({ type: 'unblock', id }) },
    })
  }, [persona, state.decisions, dispatch, toast])

  return { interested, skip, save, withdraw, block, undo: () => dispatch({ type: 'undo' }) }
}

/**
 * §3.13: after joining a team, the person's other pending interests are withdrawn, and so are the
 * team's once it is full, so nobody waits on someone who is no longer looking.
 */
export function withdrawAfterJoin(state, dispatch, m, teamFull) {
  const matched = new Set(Object.values(state.matches).map((x) => x.userId === 'u-linh' ? x.teamId : x.userId))
  const pendingOf = (persona) => Object.entries(state.decisions[persona] || {}).filter(([id, d]) => d === 'interested' && !(persona === 'u-linh' ? matched.has(id) : Object.values(state.matches).some((x) => x.teamId === 't-nextwave' && x.userId === id))).map(([id]) => id)
  let n = 0
  if (m.userId === 'u-linh') for (const id of pendingOf('u-linh')) { dispatch({ type: 'withdraw', id, persona: 'u-linh' }); n++ }
  if (m.teamId === 't-nextwave' && teamFull) for (const id of pendingOf('u-quan')) { dispatch({ type: 'withdraw', id, persona: 'u-quan' }); n++ }
  return n
}

/**
 * The one "Find" action (plan §3.5), shared by Home, the top nav, the bottom tabs and the competition page.
 * First time: ask what to find (mode modal) → Preferences → Analyzing → Discover.
 * Afterwards: straight to Discover, where the deck keeps its position.
 */
export function useStartFind() {
  const { state } = useStore()
  const { open, toast } = useUI()
  const p = state.persona
  const asked = !!state.prefs[p] || !!state.prefsSkipped[p]
  return useCallback(() => {
    if (!state.signedIn) { toast('Sign in to find your match.'); navigate('/login'); return }
    if (asked) navigate('/match/discover')
    else open({ type: 'mode' })
  }, [state.signedIn, asked, open, toast])
}

/** Simulated account actions. Nothing here is a real account: see docs/PROGRESS.md §3. */
export function useAccount() {
  const { state, dispatch } = useStore()
  const { toast, close } = useUI()
  return {
    signIn: (persona, full = '') => {
      dispatch({ type: 'signIn', persona })
      close()
      navigate(afterSignIn(full, { persona }))
      toast(`Signed in as ${PEOPLE[persona].name} (demo)`)
    },
    signOut: () => {
      dispatch({ type: 'signOut' })
      close()
      navigate('/login')
      toast('Signed out')
    },
    // A "new" account is Linh with all demo data wiped (in server mode this also resets the server sandbox).
    signUp: () => {
      dispatch({ type: 'reset', persona: 'u-linh' })
      dispatch({ type: 'signIn', persona: 'u-linh' })
      close()
      navigate('/')
      toast('Account created (demo) — you\u2019re exploring as a new student')
    },
    signedIn: state.signedIn,
  }
}
