// AI loading state (NFR02). Shows the real pipeline output from the engine step by step.
import { useEffect, useMemo, useRef, useState } from 'react'
import { Check, Loader2, AlertTriangle } from 'lucide-react'
import { CAPS, COMPETITIONS } from '../data/mock.js'
import { recommend, normalisationStats, profileIdOf, WEIGHTS } from '../engine/matching.js'
import { navigate, useStore } from '../state/store.jsx'
import { Label, SimTag } from '../components/ui.jsx'
import { completeness, prioritySenders } from '../state/extras.js'

export default function Analyzing() {
  const { state, dispatch, world, call, remote } = useStore()
  const persona = state.persona
  const isLeader = persona === 'u-quan'
  const [step, setStep] = useState(0)
  const done = useRef(false)

  const { rec, stats, example } = useMemo(() => {
    const rec = recommend(persona, world)
    const stats = normalisationStats(persona, world)
    const ex = rec.ranked.flatMap((r) => r.evidence).find((e) => e.semantic && e.skills.length > 1) || rec.ranked[0]?.evidence[0]
    return { rec, stats, example: ex }
  }, [persona, world])

  // Store the ranked queue once; already-decided profiles are not shown again.
  useEffect(() => {
    if (done.current) return
    done.current = true
    const decided = state.decisions[persona]
    // Ranking stays the engine's. On top of it: profiles that sent me a priority interest come first
    // (§3.1), and equal scores are broken by profile completeness (§3.7).
    const queue = (ranked) => {
      const fill = (id) => completeness(id, world, state).pct
      const order = ranked
        .map((r, i) => ({ id: profileIdOf(persona, r), score: r.score, i }))
        .filter((x) => !decided[x.id])
        .sort((a, b) => (b.score - a.score) || (fill(b.id) - fill(a.id)) || (a.i - b.i))
        .map((x) => x.id)
      const first = prioritySenders(state, persona, order)
      dispatch({ type: 'queue', ids: [...first, ...order.filter((id) => !first.includes(id))] })
    }
    queue(rec.ranked)
    // Server mode: the ranking comes from the API (same algorithm as the local engine).
    if (remote) call('/api/recommendations').then((r) => queue(r.ranked)).catch(() => {})
  }, []) // eslint-disable-line react-hooks/exhaustive-deps

  const reasons = rec.excluded.reduce((a, e) => ({ ...a, [e.text]: (a[e.text] || 0) + 1 }), {})
  const noun = isLeader ? 'students' : 'teams'
  const steps = [
    { k: 'Hard filter', v: `${rec.pool} ${noun} → ${rec.ranked.length} eligible`, d: Object.entries(reasons).map(([t, n]) => `${n} × ${t.toLowerCase()}`).join(' · ') },
    { k: 'Reading profiles', v: `${stats.skills} skills → ${stats.caps} capabilities`, d: 'Normalising tags like “SPSS” or “Pitch decks” into what they mean' },
    state.aiDown
      ? { k: 'Semantic matching', v: 'AI unavailable → keyword rules', d: 'Fallback: only literal keyword matches count', warn: true }
      : { k: 'Semantic matching', v: example ? `${example.skills.map((s) => `“${s}”`).join(' + ')} → ${CAPS[example.cap].label}` : 'Done', d: 'Related skills count, even without the exact keyword' },
    { k: 'Scoring', v: WEIGHTS.map((w) => `${w.label.split(' ')[0]} ${Math.round(w.weight * 100)}`).join(' · '), d: 'Unknown answers are left out, never counted against anyone' },
    { k: 'Ranking', v: `${rec.ranked.length} recommendations ready`, d: 'Each with reasons and things worth discussing' },
  ]

  useEffect(() => {
    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    const ms = reduce ? 120 : 520
    const t = setInterval(() => setStep((s) => s + 1), ms)
    return () => clearInterval(t)
  }, [])
  useEffect(() => {
    if (step > steps.length) navigate('/match/discover')
  }, [step, steps.length])

  return (
    <div className="analyze" aria-busy="true">
      <div className="analyze__panel">
        <div className="analyze__head">
          <Label>AI matching · {COMPETITIONS.bic26.short}</Label>
          {remote
            ? <SimTag title="Ranked by the Hustly Match API (formula scoring + skill embeddings computed offline with Qwen3-Embedding)">Matching server · mock data</SimTag>
            : <SimTag title="Runs in your browser on mock data; skill meanings come from embeddings computed offline with Qwen3-Embedding">Local prototype engine</SimTag>}
        </div>
        <h1 className="analyze__title">{isLeader ? 'Finding your missing piece…' : 'Finding teams that need you…'}</h1>
        <ol className="analyze__steps">
          {steps.map((s, i) => {
            const state_ = i < step ? 'done' : i === step ? 'run' : 'wait'
            return (
              <li key={s.k} className={`astep astep--${state_} ${s.warn ? 'astep--warn' : ''}`}>
                <span className="astep__n">{String(i + 1).padStart(2, '0')}</span>
                <span className="astep__ico" aria-hidden>{state_ === 'done' ? (s.warn ? <AlertTriangle /> : <Check />) : state_ === 'run' ? <Loader2 className="spin" /> : null}</span>
                <span className="astep__k">{s.k}</span>
                <span className="astep__v">{state_ !== 'wait' ? s.v : ''}</span>
                {state_ === 'done' && s.d && <span className="astep__d">{s.d}</span>}
              </li>
            )
          })}
        </ol>
        <div className="analyze__bar" aria-hidden>{steps.map((_, i) => <i key={i} className={i < step ? 'on' : ''} />)}</div>
        <button className="link link--dark" onClick={() => navigate('/match/discover')}>Skip animation</button>
      </div>
      <p className="sr-only" aria-live="polite">{step >= steps.length ? `${rec.ranked.length} recommendations ready` : `Step ${step + 1} of ${steps.length}`}</p>
    </div>
  )
}
