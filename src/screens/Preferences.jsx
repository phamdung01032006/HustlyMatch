// SCR03 Matching Preferences · SCR04 AI Team Gap (leaders) · SCR13 Edit Preferences (reuse)
import { useMemo, useState } from 'react'
import { ArrowRight, ExternalLink, GraduationCap, Rocket, Trophy, Wand2, Check, ArrowLeft } from 'lucide-react'
import { CAPS, GOALS, ROLES, TIMES, PEOPLE } from '../data/mock.js'
import { parseNote, rolesOf, teamGap } from '../engine/matching.js'
import { navigate, useStore, useUI } from '../state/store.jsx'
import { Avatar, Badge, Button, ChoiceTile, Chip, Label, Segmented, SimTag, Slots, StickerPiece } from '../components/ui.jsx'
import { GapStatus, SlotGrid } from './ModalHost.jsx'
import { PROMPTS, promptsOf, selfIdOf, slotsOf, slotLabel } from '../state/extras.js'

const GOAL_ICON = { learn: GraduationCap, prize: Trophy, product: Rocket }
const EXAMPLE = 'Mình biết phân tích dữ liệu nhưng chưa có nhiều kinh nghiệm thi. Mình muốn tìm đội nghiêm túc, thân thiện và có thể dành khoảng 8 tiếng mỗi tuần.'
const MAX_ROLES = 3 // a candidate may pick several roles; the engine scores each and keeps the best
const EXAMPLE_LEAD = 'We want someone serious who can handle data and customer research. We meet online, about 8 hours a week.'

export default function Preferences({ edit }) {
  const { state, dispatch, world } = useStore()
  const { toast } = useUI()
  const persona = state.persona
  const isLeader = persona === 'u-quan'
  const me = world.people[persona]
  const team = world.teams['t-nextwave']
  const existing = state.prefs[persona]
  const defaults = isLeader
    ? { role: null, goal: null, time: null, meeting: '', note: '' }
    : { role: [], goal: null, time: null, note: '' }
  // Candidates keep a list of roles; older saved prefs may hold a single role.
  const [f, setF] = useState(existing ? (isLeader ? existing : { ...existing, role: rolesOf(existing) }) : defaults)
  const [error, setError] = useState(null)
  // §3.6 profile answers and §3.10 weekly free time: optional, kept in this browser, not scored
  const self = selfIdOf(persona)
  const [prof, setProf] = useState(() => {
    const ps = promptsOf(self, state).slice(0, 3)
    const used = ps.map((x) => x.q)
    const spare = PROMPTS.map((_, i) => i).filter((i) => !used.includes(i))
    while (ps.length < 3) ps.push({ q: spare.shift(), a: '' })
    return { prompts: ps, slots: slotsOf(self, state) }
  })
  const setPrompt = (i, patch) => setProf((x) => ({ ...x, prompts: x.prompts.map((pp, j) => (j === i ? { ...pp, ...patch } : pp)) }))
  const toggleSlot = (k) => setProf((x) => ({ ...x, slots: x.slots.includes(k) ? x.slots.filter((y) => y !== k) : [...x.slots, k] }))
  const saveProfile = () => dispatch({ type: 'profile', patch: { prompts: prof.prompts.map((x) => ({ q: x.q, a: x.a.trim() })), slots: prof.slots } })
  const set = (k, v) => { setF((x) => ({ ...x, [k]: v })); setError(null) }
  const parsed = useMemo(() => parseNote(f.note), [f.note])
  const gap = isLeader ? teamGap('t-nextwave', world) : null
  const applied = (h) => (h.field === 'role' && !isLeader ? f.role.includes(parsed.role) : f[h.field] === parsed[h.field])
  const withHit = (x, h) => (h.field === 'role' && !isLeader
    ? (x.role.includes(parsed.role) || x.role.length >= MAX_ROLES ? x : { ...x, role: [...x.role, parsed.role] })
    : { ...x, [h.field]: parsed[h.field] })
  const differs = parsed.hits.filter((h) => !applied(h))
  const hasRole = isLeader ? !!f.role : f.role.length > 0
  const roleOn = (k) => (isLeader ? f.role === k : f.role.includes(k))
  const toggleRole = (k) => {
    if (isLeader) return set('role', f.role === k ? null : k)
    if (f.role.includes(k)) return set('role', f.role.filter((r) => r !== k))
    if (f.role.length >= MAX_ROLES) return toast(`Pick up to ${MAX_ROLES} roles — remove one first.`)
    set('role', [...f.role, k])
  }

  const submit = () => {
    if (!hasRole && !f.goal && !f.time && !f.note.trim()) {
      setError('Answer at least one question — or choose “Skip for now”.')
      document.getElementById('pref-form')?.scrollIntoView({ behavior: 'smooth', block: 'start' })
      return
    }
    saveProfile()
    dispatch({ type: 'prefs', prefs: f, skipped: false })
    if (edit) toast('Preferences updated — recommendations re-ranked')
    navigate('/match/analyzing')
  }
  const skip = () => {
    saveProfile()
    dispatch({ type: 'prefs', prefs: null, skipped: true })
    navigate('/match/analyzing')
  }

  const Q = isLeader
    ? { role: 'Which role are you recruiting for?', goal: "What's your team's goal?", time: 'How much time do you expect per week?', note: 'Anything else candidates should know?' }
    : { role: 'What role would you like to take?', goal: "What's your competition goal?", time: 'How much time can you commit per week?', note: 'Anything else we should know?' }

  return (
    <div className="page prefs">
      <div className="prefs__intro">
        {edit && <button className="backlink backlink--dark" onClick={() => history.length > 1 ? history.back() : navigate('/match/discover')}><ArrowLeft aria-hidden /> Back</button>}
        <Label className="on-dark-muted">{edit ? 'Edit preferences' : isLeader ? `Recruitment preferences · ${team.name}` : 'Matching preferences'}</Label>
        <h1 className="prefs__title">{isLeader ? <>Find your<br />missing piece.</> : <>Let's find<br />your people.</>}</h1>
        <p className="prefs__lead">{isLeader ? 'AI reads your team first, then asks only what it can’t know.' : 'Four quick questions. Everything else comes from your Hustlyspace profile.'}</p>

        {!isLeader && (
          <section className="slab slab--paper imported" aria-label="Imported from your profile">
            <div className="imported__head">
              <Label>Imported from your profile</Label>
              <Badge tone="success" icon={Check}>No need to retype</Badge>
            </div>
            <div className="imported__who">
              <Avatar id={me.id} size="md" />
              <span><b>{me.name}</b><small>{me.school} · {me.major} · {me.year}</small></span>
            </div>
            <div className="chips">{me.skills.map((s) => <Chip key={s}>{s}</Chip>)}</div>
            <p className="imported__proj"><Label>Project</Label> {me.projects[0].title}</p>
            <button className="link" onClick={() => toast('Opens your existing Hustlyspace profile editor.')}>Something wrong? Edit profile <ExternalLink aria-hidden /></button>
          </section>
        )}

        {isLeader && (
          <section className="slab slab--paper gap" aria-labelledby="gap-title">
            <div className="gap__head">
              <Label id="gap-title">AI team analysis</Label>
              <Slots filled={gap.size} capacity={gap.capacity} />
            </div>
            <h2 className="gap__team">{team.name}</h2>
            <ul className="gap__rows">
              {gap.rows.map((r) => (
                <li key={r.cap} className={`gap__row gap__row--${r.status}`}>
                  <span className="gap__cap">{CAPS[r.cap].label}</span>
                  <span className="gap__who">{r.who?.map((w) => <span key={w} className="mini-av">{w}</span>)}</span>
                  <GapStatus status={r.status} />
                  {r.note && <small className="gap__note">{r.note}</small>}
                </li>
              ))}
            </ul>
            {gap.piece && (
              <div className="piece">
                <StickerPiece className="piece__sticker" />
                <div>
                  <Label>Your missing piece</Label>
                  <p className="piece__txt"><b>{CAPS[gap.piece].label}.</b> No one shows clear evidence for it. A {ROLES[gap.suggestedRole].label} would complement your {gap.strong.slice(0, 2).map((c) => CAPS[c].label.toLowerCase()).join(' and ')} strengths.</p>
                  {f.role !== gap.suggestedRole ? (
                    <Button size="sm" variant="ink" icon={Wand2} onClick={() => set('role', gap.suggestedRole)}>Recruit a {ROLES[gap.suggestedRole].label}</Button>
                  ) : <Badge tone="success">Set as recruiting role</Badge>}
                </div>
              </div>
            )}
            <p className="fine">Covered / Unknown / Missing — skill tags alone can't tell how strong someone is, so we don't invent percentages.</p>
          </section>
        )}
      </div>

      <form id="pref-form" className="slab slab--paper prefs__form" onSubmit={(e) => { e.preventDefault(); submit() }} noValidate>
        <fieldset className="q">
          <legend><span className="q__n">01</span>{Q.role}{!isLeader && <span className="opt"> Pick up to {MAX_ROLES}</span>}</legend>
          <div className="role-grid" role={isLeader ? 'radiogroup' : 'group'} aria-label={Q.role}>
            {Object.entries(ROLES).map(([k, r]) => (
              <button type="button" key={k} role={isLeader ? 'radio' : 'checkbox'} aria-checked={roleOn(k)} className={`role ${roleOn(k) ? 'is-on' : ''}`} onClick={() => toggleRole(k)}>
                {r.label}
                {isLeader && gap.suggestedRole === k && <span className="role__ai">AI pick</span>}
              </button>
            ))}
          </div>
        </fieldset>

        <fieldset className="q">
          <legend><span className="q__n">02</span>{Q.goal}</legend>
          <div className="goal-grid" role="radiogroup" aria-label={Q.goal}>
            {Object.entries(GOALS).map(([k, g]) => (
              <ChoiceTile key={k} icon={GOAL_ICON[k]} selected={f.goal === k} onSelect={() => set('goal', f.goal === k ? null : k)} title={g.label} />
            ))}
          </div>
        </fieldset>

        <fieldset className="q">
          <legend><span className="q__n">03</span>{Q.time}</legend>
          <Segmented size="lg" label={Q.time} value={f.time} onChange={(v) => set('time', f.time === v ? null : v)} options={Object.entries(TIMES).map(([k, t]) => ({ value: k, label: t.label }))} />
        </fieldset>

        {isLeader && (
          <div className="q">
            <label className="q__label" htmlFor="meeting"><span className="q__n">04</span>When does the team meet? <span className="opt">Optional</span></label>
            <input id="meeting" className="input" placeholder="e.g. Tuesday & Saturday evenings, online" value={f.meeting} onChange={(e) => set('meeting', e.target.value)} />
            <p className="hint">Leave it empty if you haven't decided — candidates will see it as “worth discussing”, not as a minus.</p>
          </div>
        )}

        <div className="q">
          <label className="q__label" htmlFor="note"><span className="q__n">{isLeader ? '05' : '04'}</span>{Q.note} <span className="opt">Optional · any language</span></label>
          <textarea id="note" className="input input--area" rows={4} placeholder={isLeader ? 'e.g. We want someone who enjoys customer research and can commit to weekly sprints…' : 'e.g. I want a supportive team where I can improve my data analysis skills…'} value={f.note} onChange={(e) => set('note', e.target.value)} />
          {!f.note && <button type="button" className="link link--sm" onClick={() => set('note', isLeader ? EXAMPLE_LEAD : EXAMPLE)}>Try an example{isLeader ? '' : ' (in Vietnamese)'}</button>}
          {parsed.hits.length > 0 && (
            <div className="extract" aria-live="polite">
              <div className="extract__head"><Label>AI picked up</Label><SimTag>Simulated extraction</SimTag></div>
              <ul className="extract__list">
                {parsed.hits.map((h) => (
                  <li key={h.field}>
                    <span className="extract__phrase">“{h.phrase}”</span>
                    <ArrowRight aria-hidden />
                    <b>{h.label}</b>
                    {applied(h) ? <Badge tone="success">Applied</Badge> : <button type="button" className="link link--sm" onClick={() => { setF((x) => withHit(x, h)); setError(null) }}>Apply</button>}
                  </li>
                ))}
              </ul>
              {parsed.traits?.length > 0 && <div className="chips">{parsed.traits.map((t) => <Chip key={t} tone="ghost">{t}</Chip>)}</div>}
              {differs.length > 1 && <Button type="button" size="sm" variant="secondary" icon={Wand2} onClick={() => setF((x) => differs.reduce(withHit, x))}>Apply all</Button>}
            </div>
          )}
        </div>

        <fieldset className="q">
          <legend><span className="q__n">{isLeader ? '06' : '05'}</span>{isLeader ? 'Team answers' : 'Profile answers'} <span className="opt">Optional · shown on your card</span></legend>
          <div className="pq">
            {prof.prompts.map((pp, i) => (
              <div key={i} className="pq__row">
                <label className="sr-only" htmlFor={`pq-${i}`}>Question {i + 1}</label>
                <select id={`pq-${i}`} className="input pq__q" value={pp.q} onChange={(e) => setPrompt(i, { q: Number(e.target.value) })}>
                  {PROMPTS.map((t, k) => <option key={k} value={k} disabled={k !== pp.q && prof.prompts.some((o) => o.q === k)}>{t}</option>)}
                </select>
                <input className="input" maxLength={120} placeholder="Your answer, one sentence" aria-label={`Answer to: ${PROMPTS[pp.q]}`} value={pp.a} onChange={(e) => setPrompt(i, { a: e.target.value })} />
              </div>
            ))}
          </div>
          <p className="hint">They help people tell profiles apart and give them something to open with. They don't change any score.</p>
        </fieldset>

        <fieldset className="q">
          <legend><span className="q__n">{isLeader ? '07' : '06'}</span>When {isLeader ? 'is the team' : 'are you'} usually free? <span className="opt">Optional</span></legend>
          <SlotGrid slots={prof.slots} onToggle={toggleSlot} />
          <p className="hint">{prof.slots.length ? `${prof.slots.length} slot${prof.slots.length > 1 ? 's' : ''}: ${prof.slots.slice(0, 4).map(slotLabel).join(', ')}${prof.slots.length > 4 ? '…' : ''}. ` : ''}Cards show how many slots you share with each {isLeader ? 'candidate' : 'team'}.</p>
        </fieldset>

        {error && <p className="form-error" role="alert">{error}</p>}
        <div className="prefs__foot">
          <p className="hint">AI uses these to rank and explain recommendations. You can change them anytime.</p>
          <div className="prefs__btns">
            {!edit && <Button type="button" variant="ghost-ink" onClick={skip}>Skip for now</Button>}
            {edit && <Button type="button" variant="ghost-ink" onClick={() => navigate('/match/discover')}>Cancel</Button>}
            <Button type="submit" size="lg" iconRight={ArrowRight}>{edit ? 'Update recommendations' : 'Find my matches'}</Button>
          </div>
        </div>
      </form>
    </div>
  )
}
