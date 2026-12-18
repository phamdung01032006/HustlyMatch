// Matching Card — one component for both modes (SCR05 teams / SCR06 members).
// Bento layout: an ink frame holding separate cells, like a printed spec card.
// Hierarchy from the plan: fit + reason (top) → skills (centre) → goal & time
// (centre) → name/school (header) → CV/projects (Full Profile only).
import { useEffect, useState } from 'react'
import { ArrowRight, ArrowUpRight, Check, CircleHelp, Info } from 'lucide-react'
import { CAPS, GOALS, ROLES, TIMES } from '../data/mock.js'
import { rolesOf, teamGap } from '../engine/matching.js'
import { Badge, CapChip, Chip, Label, Slots, cx } from './ui.jsx'

const reduceMotion = () => typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches

/* Counts up to the score once when a card appears. Screen readers get the
   final value from the button label, never the moving number. */
function useCountUp(target, ms = 700) {
  const [n, setN] = useState(() => (reduceMotion() ? target : 0))
  useEffect(() => {
    if (reduceMotion()) { setN(target); return }
    let raf; const t0 = performance.now()
    const tick = (t) => {
      const p = Math.min(1, (t - t0) / ms)
      setN(Math.round(target * (1 - Math.pow(1 - p, 3))))
      if (p < 1) raf = requestAnimationFrame(tick)
    }
    raf = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(raf)
  }, [target, ms])
  return n
}

export default function MatchCard({ result, world, persona, onDetails, onProfile, saved, compact }) {
  const isLeader = persona === 'u-quan'
  const id = isLeader ? result.userId : result.teamId
  const e = isLeader ? world.people[id] : world.teams[id]
  const matchedSkills = new Set(result.evidence.filter((x) => x.w >= 0.6).flatMap((x) => x.skills))
  const teamStrong = !isLeader ? teamGap(id, world).strong.slice(0, 4) : []
  const expN = (e.competitions?.length || 0) + (e.projects?.length || 0)
  const evidence = result.evidence.filter((x) => x.w >= 0.6).slice(0, 2)
  const shown = useCountUp(result.score)
  const levelLabel = result.fallback ? 'Rule-based' : result.level.label

  return (
    <article className={cx('mcard', compact && 'mcard--compact')} aria-label={`${e.name}, ${result.score}% fit`}>
      <header className="mc-cell mc-title">
        <h2 className="mcard__name">{e.name}<span className="mc-dot" aria-hidden>.</span></h2>
        <p className="mcard__meta">
          {!isLeader && <Slots filled={e.members.length} capacity={e.capacity} />}
          {isLeader && e.year && <span>{e.year}</span>}
          {saved && <Badge tone="info" icon={null}>Saved</Badge>}
          {result.limitedInfo && <Badge tone="unknown">Limited info</Badge>}
        </p>
      </header>

      <div className={cx('mc-cell mc-tile', `mc-tile--${e.accent || 'sky'}`)} aria-hidden>
        <span className="mc-tile__dots" />
        <span className="mc-tile__ini">{e.initials}</span>
      </div>

      <button type="button" className={cx('mc-cell mc-score', `mc-score--${result.level.key}`)} onClick={onDetails}
        aria-label={`${result.score}% fit, ${levelLabel}. Open compatibility details`}>
        <span className="mc-score__hatch" aria-hidden />
        <span className="mc-score__body" aria-hidden>
          <span className="mc-score__num">{shown}</span>
          <span className="mc-score__pct">%</span>
          <span className="mc-score__lvl">{levelLabel}</span>
        </span>
      </button>

      <section className="mc-cell mc-why">
        <p className="mc-kv" aria-label={`${e.school}, ${e.major}`}>
          <span><i>school:</i> {e.school}</span>
          <span><i>{isLeader ? 'major:' : 'field:'}</i> {e.major}</span>
        </p>
        <Label>Why you match</Label>
        <p className="mcard__headline">{result.headline}</p>
        {!compact && evidence.length > 0 && (
          <ul className="mcard__ev" aria-label="Evidence from the profile">
            {evidence.map((ev) => (
              <li key={ev.cap}>
                <span className="ev-skills">{ev.skills.join(' · ')}</span>
                <span className="ev-to">
                  <ArrowRight aria-label="shows" />
                  <b>{CAPS[ev.cap].label}</b>
                  {ev.semantic && <span className="semtag" title="Related skill recognised by AI — a keyword filter would miss it">semantic</span>}
                </span>
              </li>
            ))}
          </ul>
        )}
        {!compact && result.discuss[0] && <p className="mcard__disc"><CircleHelp aria-hidden />{result.discuss[0].text}</p>}
      </section>

      <section className="mc-cell mc-skills">
        {isLeader ? (
          <>
            <div>
              <Label>Skills</Label>
              <div className="chips">{e.skills.map((s) => <Chip key={s} tone={matchedSkills.has(s) ? 'covered' : 'plain'} icon={matchedSkills.has(s) ? Check : undefined}>{s}</Chip>)}</div>
            </div>
            <div>
              <Label>Wants to be</Label>
              <div className="chips">{rolesOf(e).length ? rolesOf(e).map((r) => <Chip key={r} tone="need">{ROLES[r].label}</Chip>) : <Chip tone="ghost" icon={CircleHelp}>Not set</Chip>}</div>
            </div>
          </>
        ) : (
          <>
            <div>
              <Label>They need</Label>
              <div className="chips">{result.needs.map((c) => <CapChip key={c} cap={c} tone={result.matched.includes(c) ? 'covered' : 'need'} icon={result.matched.includes(c) ? Check : undefined} />)}</div>
            </div>
            <div>
              <Label>Team has</Label>
              <div className="chips">{teamStrong.length ? teamStrong.map((c) => <CapChip key={c} cap={c} tone="plain" />) : <Chip tone="ghost">Not enough detail</Chip>}</div>
            </div>
          </>
        )}
      </section>

      <dl className="mc-specs">
        <div className={cx('mc-cell', !e.goal && 'is-unset')}><dt>Goal</dt><dd>{e.goal ? GOALS[e.goal].short : 'Not set'}</dd></div>
        <div className={cx('mc-cell', !e.time && 'is-unset')}><dt>Time / week</dt><dd>{e.time ? TIMES[e.time].label : 'Not set'}</dd></div>
        {isLeader ? (
          <div className="mc-cell"><dt>Experience</dt><dd>{expN === 0 ? 'None listed' : `${e.projects.length} project${e.projects.length === 1 ? '' : 's'} · ${e.competitions.length || 'first'} comp.`}</dd></div>
        ) : (
          <div className={cx('mc-cell', !e.meeting && 'is-unset')}><dt>Meets</dt><dd>{e.meeting || 'Not set'}</dd></div>
        )}
      </dl>

      <footer className="mc-cell mc-foot">
        <button className="link" onClick={onProfile}>View full profile <ArrowUpRight aria-hidden /></button>
        <button className="link link--muted" onClick={onDetails}><Info aria-hidden /> How this score works</button>
      </footer>
    </article>
  )
}
