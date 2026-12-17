// SCR01 — Competition Detail (existing Hustlyspace page + new Hustly Match entry point)
import { useState } from 'react'
import { ArrowRight, ArrowUpRight, CalendarDays, List, Trophy, Users } from 'lucide-react'
import { CAPS, COMPETITIONS } from '../data/mock.js'
import { filterTeams, filterCandidates, needsOf } from '../engine/matching.js'
import { navigate, useStore, useUI, matchesFor } from '../state/store.jsx'
import { AvatarStack, Badge, Button, Label, Segmented, StickerPiece, StickerStar, Slots } from '../components/ui.jsx'

const comp = COMPETITIONS.bic26

export default function CompetitionDetail() {
  const { state, world } = useStore()
  const { open, toast } = useUI()
  const [tab, setTab] = useState('overview')
  const p = state.persona
  const hasPrefs = !!state.prefs[p] || state.prefsSkipped[p]
  const q = state.queue[p]
  const left = q ? Math.max(0, q.ids.length - q.pos) : 0
  const recruitingIds = filterTeams('nobody', world).eligible
  const teamsRecruiting = recruitingIds.length
  // Most-wanted capabilities across recruiting teams (real counts from the data)
  const allWanted = Object.entries(recruitingIds.flatMap((id) => needsOf(world.teams[id], world)).reduce((a, c) => ({ ...a, [c]: (a[c] || 0) + 1 }), {}))
    .sort((a, b) => b[1] - a[1])
  const wanted = allWanted.slice(0, 3)
  const studentsLooking = filterCandidates('t-nextwave', world).eligible.length
  const active = matchesFor(state, p).filter((m) => ['matched', 'connecting', 'invited'].includes(m.status)).length

  const start = () => (hasPrefs ? navigate('/match/discover') : open({ type: 'mode' }))
  const nw = world.teams['t-nextwave']

  return (
    <div className="page container">
      <nav className="crumbs" aria-label="Breadcrumb">
        <a href="#/" onClick={(e) => { e.preventDefault(); toast('Competition list is an existing Hustlyspace page.') }}>Competitions</a>
        <span aria-hidden>/</span>
        <span aria-current="page">{comp.name}</span>
      </nav>

      <section className="comp-bento" aria-label="Competition summary">
        {/* A — competition hero (existing content, restyled) */}
        <article className="slab slab--ember comp-hero">
          <div className="comp-hero__top">
            <Label>Competition · 2026 · {comp.organizer}</Label>
            <Badge tone="success">{comp.registration}</Badge>
          </div>
          <h1 className="comp-hero__title">Business Innovation Challenge <span className="comp-hero__yr">2026</span></h1>
          <p className="comp-hero__tag">{comp.tagline}</p>
          <dl className="specs specs--ember">
            <div><dt>Team size</dt><dd>{comp.teamSize[0]}–{comp.teamSize[1]} members</dd></div>
            <div><dt>Register by</dt><dd>{comp.deadline}</dd></div>
            <div><dt>Prize</dt><dd>{comp.prize}</dd></div>
          </dl>
          <div className="comp-hero__cta">
            <Button variant="ink" onClick={() => toast("Opens Hustlyspace's existing registration flow — outside this prototype.")}>Register now</Button>
          </div>
        </article>

        {/* B — NEW: Hustly Match entry point at the moment of need */}
        <article className="slab slab--paper comp-match" aria-labelledby="cm-title">
          <StickerPiece className="comp-match__piece" />
          <StickerStar className="comp-match__star" />
          <Label className="comp-match__eyebrow"><span className="dot-new" aria-hidden /> New · Hustly Match</Label>
          {hasPrefs ? (
            <>
              <h2 id="cm-title" className="comp-match__title">Welcome back.</h2>
              <p className="comp-match__txt">
                {left > 0 ? `${left} recommendation${left > 1 ? 's' : ''} left in your deck` : 'You’ve seen all recommendations'}
                {active > 0 && ` · ${active} active match${active > 1 ? 'es' : ''}`}.
              </p>
              <div className="comp-match__actions">
                <Button size="lg" iconRight={ArrowRight} onClick={start}>Continue matching</Button>
                <Button variant="secondary" onClick={() => navigate('/match/preferences/edit')}>Edit preferences</Button>
              </div>
            </>
          ) : (
            <>
              <h2 id="cm-title" className="comp-match__title">Still looking for teammates?</h2>
              <p className="comp-match__txt">Get matched with people who complement your skills and share your goals — and see exactly why you fit.</p>
              <div className="comp-match__actions">
                <Button size="lg" iconRight={ArrowRight} onClick={start}>Find your match</Button>
                <Button variant="secondary" icon={List} onClick={() => { navigate('/match/discover/list') }}>Browse teams manually</Button>
              </div>
            </>
          )}
          <div className="comp-match__peek">
            <Label>Most wanted right now</Label>
            <ul>
              {wanted.map(([c, n]) => (
                <li key={c}><b>{CAPS[c].label}</b><span className="comp-match__bar" aria-hidden><i style={{ width: `${(n / teamsRecruiting) * 100}%` }} /></span><span>{n} of {teamsRecruiting} teams</span></li>
              ))}
            </ul>
            <AvatarStack ids={recruitingIds} max={7} size="sm" />
          </div>
          <p className="comp-match__stats">
            <span><b>{teamsRecruiting}</b> teams recruiting</span>
            <span><b>{studentsLooking}</b> students looking</span>
          </p>
        </article>

        {/* C — how it works (value proposition in 3 beats) */}
        <article className="slab slab--outline comp-how" aria-label="How Hustly Match works">
          <ol className="how">
            <li><span className="how__n">01</span><b>Tell us what you need</b><span>Role, goal, weekly time. Your profile does the rest.</span></li>
            <li><span className="how__n">02</span><b>See why you fit</b><span>Every recommendation shows its reasons — and what's missing.</span></li>
            <li><span className="how__n">03</span><b>Match when both say yes</b><span>No cold messages. You connect only on mutual interest.</span></li>
          </ol>
        </article>

        {/* D — a recruiting team snapshot (existing data, new framing) */}
        <article className="slab slab--sun comp-snap" aria-label="Recruiting now">
          <Label>Recruiting now</Label>
          <div className="comp-snap__row">
            <span className="comp-snap__num">{nw.capacity - nw.members.length}</span>
            <span className="comp-snap__txt">open slot{nw.capacity - nw.members.length === 1 ? '' : 's'} in <b>The Next Wave</b><Slots filled={nw.members.length} capacity={nw.capacity} /></span>
          </div>
        </article>
      </section>

      {/* Ticker tape — the same real counts as "Most wanted", set in motion */}
      <Ticker items={[
        `${teamsRecruiting} teams recruiting`,
        ...allWanted.map(([c, n]) => `${CAPS[c].label} wanted by ${n}`),
        `${studentsLooking} students looking`,
        'Match when both say yes',
      ]} />

      <section className="comp-body">
        <Segmented label="Competition sections" value={tab} onChange={setTab} options={[{ value: 'overview', label: 'Overview' }, { value: 'timeline', label: 'Timeline', icon: CalendarDays }, { value: 'rules', label: 'Rules' }]} />
        <div className="comp-body__panel">
          {tab === 'overview' && (
            <div className="prose">
              <h3>About the challenge</h3>
              <p>Teams of 3–4 students pitch a business idea that solves a real problem for Vietnamese consumers. Strong teams usually combine business strategy, market research, data and a confident pitch — which is why who you team up with matters as much as the idea.</p>
              <h3>What judges look for</h3>
              <ul className="ticks">
                <li><Trophy aria-hidden /> A real, validated customer problem</li>
                <li><Users aria-hidden /> A team with complementary skills</li>
                <li><ArrowUpRight aria-hidden /> Evidence: interviews, numbers, a prototype</li>
              </ul>
            </div>
          )}
          {tab === 'timeline' && (
            <ol className="timeline">
              {comp.rounds.map((r) => (
                <li key={r.title}><span className="timeline__d">{r.date}</span><span>{r.title}</span></li>
              ))}
            </ol>
          )}
          {tab === 'rules' && (
            <div className="prose">
              <ul className="ticks">
                <li>Teams of {comp.teamSize[0]}–{comp.teamSize[1]} current university students.</li>
                <li>Each student can join only one team in this competition.</li>
                <li>Only the team leader (or a member they authorise) can recruit.</li>
                <li>Teams must be complete before {comp.deadline}.</li>
              </ul>
              <p className="muted">These rules also drive Hustly Match's hard filters: full teams, ineligible students and existing members are never recommended.</p>
            </div>
          )}
        </div>
      </section>
      <footer className="foot">
        <span>Hustly Match prototype · HACK@HUSTLY 2026 · all people and teams are fictional</span>
        <a href="#/kit">Design system</a>
      </footer>
    </div>
  )
}

function Ticker({ items }) {
  const run = items.map((t, i) => <span key={i} className="ticker__item">{t}<i className="ticker__sep" /></span>)
  return (
    <div className="ticker" aria-hidden>
      <div className="ticker__track">{run}{run}</div>
    </div>
  )
}
