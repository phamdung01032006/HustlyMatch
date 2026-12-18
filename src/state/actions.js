// Interaction logic shared by cards, list rows, profile modal and My Matches.
// Follows AD04: validate availability → save interest → check reciprocal → match.
import { useCallback } from 'react'
import { TEAMS, PEOPLE } from '../data/mock.js'
import { given } from '../engine/matching.js'
import { matchKey, navigate, pairOf, reciprocal, useStore, useUI } from './store.jsx'
import { afterSignIn } from './nav.js'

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

  const interested = useCallback(async (id) => {
    if (remote) {
      // The server checks availability and reciprocal interest (AD04) and creates the match.
      // Move on at once (the card flies off now); the reply then corrects the outcome if needed.
      dispatch({ type: 'decide', id, decision: 'interested', local: true })
      let r
      try { r = await call('/api/decisions', { method: 'POST', body: { profileId: id, decision: 'interested' } }) } catch { return 'error' }
      if (r.result === 'unavailable') {
        dispatch({ type: 'decide', id, decision: 'unavailable', local: true })
        open({ type: 'unavailable', id, reason: r.reason || undefined })
        return 'unavailable'
      }
      if (r.result === 'matched') { setTimeout(() => open({ type: 'match', matchId: r.matchId, simulated: r.simulated }), 260); return 'matched' }
      toast(`Interest sent to ${nameOf(persona, id)}. You'll match if they're interested too.`, { tone: 'info' })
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
    toast(`Interest sent to ${nameOf(persona, id)}. You'll match if they're interested too.`, { tone: 'info' })
    return 'pending'
  }, [persona, state, dispatch, open, toast, stillAvailable, remote, call])

  const skip = useCallback((id) => {
    dispatch({ type: 'decide', id, decision: 'skipped' })
    toast(`Skipped ${nameOf(persona, id)}`, { action: { label: 'Undo', run: () => dispatch({ type: 'undo' }) } })
  }, [persona, dispatch, toast])

  const save = useCallback((id, advance = false) => {
    const was = state.saved[persona].includes(id)
    dispatch({ type: 'save', id, advance })
    toast(was ? `Removed ${nameOf(persona, id)} from saved` : `Saved ${nameOf(persona, id)} — no request sent`, { tone: was ? undefined : 'success' })
  }, [persona, state.saved, dispatch, toast])

  const withdraw = useCallback((id) => {
    dispatch({ type: 'withdraw', id })
    toast(`Interest in ${nameOf(persona, id)} withdrawn`)
  }, [persona, dispatch, toast])

  return { interested, skip, save, withdraw, undo: () => dispatch({ type: 'undo' }) }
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

/** Simulated account actions. Nothing here is a real account: see docs/LOGIN_FLOW_PLAN.md §0. */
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
