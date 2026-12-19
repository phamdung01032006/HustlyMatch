// Matching Card — one component for both modes (SCR05 teams / SCR06 members).
// Bento layout: an ink frame holding separate cells, like a printed spec card.
// Hierarchy from the plan: fit + reason (top) → skills (centre) → goal & time
// (centre) → name/school (header) → CV/projects (Full Profile only).
import { useEffect, useState } from 'react'
import { ArrowRight, ArrowUpRight, Check, CircleHelp, Info, Star, ShieldCheck, CalendarClock, Users, MoreHorizontal, Quote } from 'lucide-react'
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

export default function MatchCard({ result, world, persona, onDetails, onProfile, onMore, saved, compact, extra = {} }) {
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
    <article className={cx('mcard', compact && 'mcard--compact', extra.priority && 'mcard--prio')} aria-label={`${e.name}, ${result.score}% fit${extra.priority ? ', sent you a priority interest' : ''}`}>
      <header className="mc-cell mc-title">
        <h2 className="mcard__name">{e.name}<span className="mc-dot" aria-hidden>.</span></h2>
        <p className="mcard__meta">
          {!isLeader && <Slots filled={e.members.length} capacity={e.capacity} />}
          {isLeader && e.year && <span>{e.year}</span>}
          {saved && <Badge tone="info" icon={null}>Saved</Badge>}
          {result.limitedInfo && <Badge tone="unknown">Limited info</Badge>}
          {extra.badges?.[0] && <span className="mc-trust" title={extra.badges.map((b) => b.label).join(' · ')}><ShieldCheck aria-hidden />{extra.badges[0].label}{extra.badges.length > 1 && <i> +{extra.badges.length - 1}</i>}</span>}
          {extra.together > 0 && <span className="mc-free" title="Weekly time slots you're both free"><CalendarClock aria-hidden />{extra.together} free slot{extra.together > 1 ? 's' : ''} together</span>}
          {extra.pair && <span className="mc-pair"><Users aria-hidden />You + {extra.pair.friend}{extra.pair.covers.length > 0 && <> · {extra.pair.friend} covers {extra.pair.covers.map((c) => CAPS[c].label).join(', ')}</>}</span>}
          {extra.withPair && <span className="mc-pair"><Users aria-hidden />Comes with {extra.withPair} · needs 2 slots</span>}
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
        {extra.priority && (
          <p className="mc-prio"><Star aria-hidden /><span><b>Priority interest</b> “{extra.priority.note}”</span></p>
        )}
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
        {!compact && extra.prompt && <p className="mc-prompt"><Quote aria-hidden /><span><i>{extra.prompt.q}</i> {extra.prompt.a}</span></p>}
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
        {onMore && <button type="button" className="mc-more" onClick={onMore} aria-label={`More options for ${e.name}: hide or report`}><MoreHorizontal aria-hidden /></button>}
      </footer>
    </article>
  )
}
