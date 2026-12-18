// ---------------------------------------------------------------------------
// HUSTLY MATCH ENGINE — hybrid matching, as specified in AD03 of the plan.
//
//   hard filter (business rules)  →  normalise skills into capabilities
//   →  weighted score (40/20/20/15/5)  →  grounded explanation  →  rank
//
// The "semantic" step reads backend/app/data/skill_caps.json, built offline with the
// Qwen3-Embedding-0.6B sentence embedding model (scripts/build_skill_caps.py). Scores are
// two-way: b = candidate fits team, a = team fits candidate, final = harmonic mean.
// See docs/MATCHING.md. Runs in the browser (offline mode) and, as a Python port, in the API.
// ---------------------------------------------------------------------------
import { CAPS, LITERAL_TAGS, SOFT_SKILLS, KEYWORDS, ROLES, CAP_TO_ROLE, GOALS, TIMES, COMPETITIONS, PEOPLE, TEAMS, BIC_POOL } from '../data/mock.js'
import SKILL_CAPS from '../../backend/app/data/skill_caps.json' with { type: 'json' }

// Same algorithm as backend/app/engine.py. backend/tests/test_parity.py checks that both
// produce identical results, so change them together.

export const WEIGHTS = [
  { key: 'skill', label: 'Skill complement', weight: 0.4 },
  { key: 'role', label: 'Role fit', weight: 0.2 },
  { key: 'goal', label: 'Shared goal', weight: 0.2 },
  { key: 'time', label: 'Weekly commitment', weight: 0.15 },
  { key: 'exp', label: 'Relevant experience', weight: 0.05 },
]

const NICK = { 'u-minhanh': 'Minh Anh', 'u-ducanh': 'Đức Anh', 'u-hamy': 'Hà My', 'u-thutrang': 'Trang', 'u-phuongthao': 'Thảo', 'u-giabao': 'Bảo', 'u-khanhvy': 'Vy', 'u-tuankiet': 'Kiệt', 'u-hoangnam': 'Nam' }
export const given = (person) => NICK[person.id] || person.name.split(' ').slice(-1)[0]

const clamp01 = (v) => Math.max(0, Math.min(1, v))
/** Weighted mean over criteria whose value is known (BR11: unknowns don't count). null if none known. */
function weightedKnown(criteria) {
  let num = 0
  let den = 0
  for (const c of criteria) if (c.value !== null) { num += c.value * c.weight; den += c.weight }
  return den ? num / den : null
}
const uniq = (arr) => [...new Set(arr)]
const capLabel = (c) => (c === 'design' ? CAPS[c].label : CAPS[c].label.toLowerCase())
export const listCaps = (caps) => {
  const l = caps.map(capLabel)
  return l.length <= 1 ? l.join('') : `${l.slice(0, -1).join(', ')} and ${l.slice(-1)}`
}

// --- World: static mock data + live state overrides (joins, closed recruitment, prefs) ---
export function buildWorld(state) {
  const teams = {}
  for (const t of Object.values(TEAMS)) {
    const members = state.members?.[t.id] || t.members
    const recruitingOverride = state.recruiting?.[t.id]
    teams[t.id] = {
      ...t,
      members,
      recruiting: recruitingOverride ?? t.recruiting,
      closedReason: state.closedReason?.[t.id] || null,
    }
  }
  // Leader preferences for The Next Wave come from demo persona Quân.
  const qp = state.prefs?.['u-quan']
  if (qp) Object.assign(teams['t-nextwave'], { needRole: qp.role ?? teams['t-nextwave'].needRole, goal: qp.goal ?? null, time: qp.time ?? null, meeting: qp.meeting || null, note: qp.note || '' })

  const people = {}
  for (const pp of Object.values(PEOPLE)) people[pp.id] = { ...pp }
  const lp = state.prefs?.['u-linh']
  if (lp) Object.assign(people['u-linh'], { role: lp.role ?? null, goal: lp.goal ?? null, time: lp.time ?? null, note: lp.note || '' })
  if (state.prefsSkipped?.['u-linh'] && !lp) Object.assign(people['u-linh'], { role: null, goal: null, time: null, note: '' })

  const teamOf = {}
  for (const t of Object.values(teams)) if (t.competition === 'bic26') t.members.forEach((m) => { teamOf[m] = t.id })
  return { teams, people, teamOf, semantic: !state.aiDown }
}

// --- Capability extraction (docs/MATCHING.md §3) -------------------------------
const keywordCaps = (skill) => Object.entries(KEYWORDS).filter(([, kws]) => kws.some((k) => skill.toLowerCase().includes(k))).map(([c]) => c)
const round3 = (x) => Math.round(x * 1000) / 1000

/** Lower-case and strip Vietnamese diacritics (đ → d). Must match engine.py fold(). */
export const fold = (s) => s.toLowerCase().replace(/đ/g, 'd').normalize('NFD').replace(/\p{M}/gu, '').trim()

const SOFT = new Set(SOFT_SKILLS.map(fold))
const LITERAL = new Map(Object.entries(LITERAL_TAGS).map(([k, v]) => [fold(k), v]))
const VOCAB = new Map(Object.keys(SKILL_CAPS.skills).map((k) => [fold(k), k]))

// Character-trigram profile of a folded string, for spelling-level nearest match.
const grams = (f) => {
  const s = ` ${f} `
  const m = new Map()
  for (let i = 0; i + 3 <= s.length; i++) m.set(s.slice(i, i + 3), (m.get(s.slice(i, i + 3)) || 0) + 1)
  return m
}
const VOCAB_GRAMS = [...VOCAB.keys()].map((f) => [f, grams(f)])
function trigramCos(a, b) {
  let dot = 0
  for (const [g, n] of a) dot += n * (b.get(g) || 0)
  let na = 0
  for (const n of a.values()) na += n * n
  let nb = 0
  for (const n of b.values()) nb += n * n
  return dot / Math.sqrt(na * nb)
}

/**
 * One raw skill → [[cap, weight], ...] (§3.3 order):
 * soft skill → none · Hustlyspace tag → hand weights · embedding table (exact, then unaccented)
 * → nearest spelling (trigram cosine ≥ 0.5, weight scaled by it) → keyword rules → none.
 */
export function skillPairs(skill, semantic = true) {
  if (!semantic) return keywordCaps(skill).map((c) => [c, 1])
  const f = fold(skill)
  if (!f || SOFT.has(f)) return []
  if (LITERAL.has(f)) return LITERAL.get(f)
  const known = SKILL_CAPS.skills[skill] ? skill : VOCAB.get(f)
  if (known) return Object.entries(SKILL_CAPS.skills[known])
  const g = grams(f)
  let best = null
  let bestSim = 0
  for (const [vf, vg] of VOCAB_GRAMS) {
    const sim = trigramCos(g, vg)
    if (sim > bestSim) { bestSim = sim; best = vf }
  }
  if (best && bestSim >= 0.5) return Object.entries(SKILL_CAPS.skills[VOCAB.get(best)]).map(([c, w]) => [c, round3(w * bestSim)])
  return keywordCaps(skill).map((c) => [c, 1])
}

/** skills → { cap: { w, skills[], literal } }. semantic=false → naive keyword rules only. */
export function capsFrom(skills, semantic = true) {
  const out = {}
  for (const s of skills || []) {
    const pairs = skillPairs(s, semantic)
    for (const [c, w] of pairs) {
      const cur = out[c] || { w: 0, skills: [], literal: false }
      cur.w = Math.max(cur.w, w)
      cur.skills.push(s)
      if (keywordCaps(s).includes(c)) cur.literal = true
      out[c] = cur
    }
  }
  return out
}

export function teamCaps(team, world) {
  const out = {}
  for (const id of team.members) {
    const m = world.people[id]
    const caps = capsFrom(m.skills, world.semantic)
    for (const [c, v] of Object.entries(caps)) {
      const cur = out[c] || { w: 0, who: [], skills: [] }
      cur.w = Math.max(cur.w, v.w)
      if (v.w >= 0.6) cur.who.push(m.initials)
      cur.skills.push(...v.skills)
      out[c] = cur
    }
  }
  return out
}

/** What the team needs, most important first: the leader's role, then "Looking for" tags. */
export function needsOf(team, world) {
  const roleCaps = team.needRole ? ROLES[team.needRole].caps : []
  const tagCaps = Object.keys(capsFrom(team.lookingFor, world.semantic))
  return uniq([...roleCaps, ...tagCaps]).slice(0, 3)
}

/**
 * Need weights n_c (MATCHING.md §4): recruited role 1.0, "Looking for" tags 0.8,
 * competition focus capabilities the team doesn't cover yet 0.5. Keeps insertion order.
 */
export function needWeights(team, world, tc = teamCaps(team, world)) {
  const n = {}
  const add = (c, w) => { n[c] = Math.max(n[c] || 0, w) }
  if (team.needRole) ROLES[team.needRole].caps.forEach((c) => add(c, 1))
  Object.keys(capsFrom(team.lookingFor, world.semantic)).forEach((c) => add(c, 0.8))
  for (const c of COMPETITIONS[team.competition]?.focusCaps || []) if (!(tc[c]?.w >= 0.6)) add(c, 0.5)
  return n
}

/** A candidate's wanted roles as a list: `role` may be one key, a list of keys (multi-select), or empty. */
export const rolesOf = (p) => (Array.isArray(p?.role) ? p.role : p?.role ? [p.role] : []).filter((r) => ROLES[r])
const roleLabels = (rs, sep = ', ') => rs.map((r) => ROLES[r].label).join(sep)

/** Role fit for one wanted role: exact = 1, shares a needed capability = 0.7, otherwise 0.3 (0.35 if the team named no role). */
function roleFit(r, team, needs) {
  const overlaps = ROLES[r].caps.some((c) => needs.includes(c))
  if (!team.needRole) return { value: overlaps ? 0.7 : 0.35, note: 'Team named no role — compared with its “Looking for” tags' }
  if (r === team.needRole) return { value: 1, note: '' }
  if (overlaps) return { value: 0.7, note: `${ROLES[r].label} overlaps with the ${ROLES[team.needRole].label} role` }
  return { value: 0.3, note: `${ROLES[r].label} ≠ ${ROLES[team.needRole].label}` }
}

/** Cosine between a role's capabilities (as a 0/1 vector) and the need weights. */
function roleNeedCos(roleKey, n) {
  const caps = ROLES[roleKey].caps
  const dot = caps.reduce((a, c) => a + (n[c] || 0), 0)
  const nn = Math.sqrt(Object.values(n).reduce((a, w) => a + w * w, 0))
  return nn ? dot / (Math.sqrt(caps.length) * nn) : 0
}

// --- Hard filter (business rules) -------------------------------------------
export function filterTeams(userId, world, competitionId = 'bic26') {
  const eligible = []
  const excluded = []
  const ownTeam = world.teamOf[userId]
  for (const t of Object.values(world.teams)) {
    let reason = null
    if (t.competition !== competitionId) reason = { code: 'BR01', text: 'Different competition' }
    else if (t.members.includes(userId)) reason = { code: 'BR04', text: 'Your own team' }
    else if (t.members.length >= t.capacity) reason = { code: 'BR02', text: 'Team is full' }
    else if (!t.recruiting) reason = { code: 'BR02', text: 'Recruitment closed' }
    if (reason) excluded.push({ id: t.id, name: t.name, ...reason })
    else eligible.push(t.id)
  }
  return { eligible: ownTeam ? [] : eligible, excluded, blockedBy: ownTeam || null }
}

export function filterCandidates(teamId, world) {
  const team = world.teams[teamId]
  const eligible = []
  const excluded = []
  for (const id of BIC_POOL) {
    const pp = world.people[id]
    let reason = null
    if (team.members.includes(id)) reason = { code: 'BR04', text: 'Already on your team' }
    else if (!pp.eligible) reason = { code: 'BR03', text: 'Not eligible for this competition' }
    else if (world.teamOf[id]) reason = { code: 'BR02', text: 'Already in another team' }
    if (reason) excluded.push({ id, name: pp.name, ...reason })
    else eligible.push(id)
  }
  return { eligible, excluded }
}

// --- Scoring -----------------------------------------------------------------
const GOAL_FIT = { learn: { learn: 1, prize: 0.45, product: 0.5 }, prize: { learn: 0.45, prize: 1, product: 0.6 }, product: { learn: 0.5, prize: 0.6, product: 1 } }
const TIME_FIT = [1, 0.55, 0.15]

export function levelOf(score) {
  if (score >= 85) return { key: 'strong', label: 'Strong fit' }
  if (score >= 70) return { key: 'good', label: 'Good fit' }
  if (score >= 55) return { key: 'possible', label: 'Possible fit' }
  return { key: 'low', label: 'Low fit' }
}

/**
 * Score one person ↔ one team. `perspective` decides the wording only:
 *  'user' → Linh reading about a team · 'team' → a leader reading about a candidate.
 */
export function scorePair(userId, teamId, world, perspective = 'user', opts = {}) {
  const user = world.people[userId]
  const team = world.teams[teamId]
  const sem = world.semantic
  const isUser = perspective === 'user'
  const who = isUser ? 'you' : given(user)
  const Who = isUser ? 'You' : given(user)
  const theirTeam = isUser ? team.name : 'your team'

  const needs = needsOf(team, world)
  const uc = capsFrom(user.skills, sem)
  const tc = teamCaps(team, world)
  const n = needWeights(team, world, tc)

  // 1 · Skill complement (40%): only what the candidate adds on top of the team (§5.1)
  const coverage = needs.map((c) => ({ cap: c, w: uc[c]?.w || 0 }))
  const nSum = Object.values(n).reduce((a, w) => a + w, 0)
  const gain = nSum ? Object.entries(n).reduce((a, [c, w]) => a + w * Math.max(0, (uc[c]?.w || 0) - (tc[c]?.w || 0)), 0) / nSum : 0
  const userStrong = Object.entries(uc).filter(([, v]) => v.w >= 0.6).map(([c]) => c)
  const novelty = userStrong.length ? userStrong.filter((c) => !(tc[c]?.w >= 0.6)).length / userStrong.length : 0
  const skill = clamp01(0.75 * gain + 0.25 * novelty)

  // 2 · Role fit (20%). A candidate may pick several roles: each is scored, the best one counts.
  const uRoles = rolesOf(user)
  let role = null
  let roleNote = ''
  for (const r of uRoles) {
    const f = roleFit(r, team, needs)
    if (role === null || f.value > role) { role = f.value; roleNote = f.note }
  }

  // 3 · Goal (20%) · 4 · Time (15%) — null when either side hasn't said (BR11: flag, don't penalise)
  const goal = user.goal && team.goal ? GOAL_FIT[user.goal][team.goal] : null
  const time = user.time && team.time ? TIME_FIT[Math.abs(TIMES[user.time].idx - TIMES[team.time].idx)] : null

  // 5 · Experience (5%) — deliberately low weight so first-timers aren't buried
  const expN = (user.competitions?.length || 0) + (user.projects?.length || 0)
  const exp = Math.min(0.95, 0.55 + 0.15 * expN)

  // b = how well the candidate fits the team (the five PDF criteria, 40/20/20/15/5)
  const values = { skill, role, goal, time, exp }
  const criteria = WEIGHTS.map((w) => ({ ...w, value: values[w.key] }))
  const b = weightedKnown(criteria)

  // a = how well the team fits the candidate: role on offer, goal, hours (§5.2)
  const roleUser = uRoles.length ? Math.max(...uRoles.map((r) => roleNeedCos(r, n))) : null
  const criteriaA = [
    { key: 'roleUser', label: 'Role on offer', weight: 0.35, value: roleUser },
    { key: 'goal', label: 'Shared goal', weight: 0.35, value: goal },
    { key: 'time', label: 'Weekly commitment', weight: 0.3, value: time },
  ]
  const a = weightedKnown(criteriaA)

  // Harmonic mean: a pair that only fits one way scores low (reciprocal matching, BR06).
  const final = a === null ? b : a + b > 0 ? (2 * a * b) / (a + b) : 0
  const score = Math.round(final * 100)
  const unknowns = criteria.filter((c) => c.value === null).map((c) => c.key)

  // --- Evidence (BR10: only from skills actually on the profile) ---
  const evidence = coverage.filter((c) => c.w > 0).map((c) => ({ cap: c.cap, w: c.w, skills: uniq(uc[c.cap].skills), semantic: !uc[c.cap].literal }))
  const matched = coverage.filter((c) => c.w >= 0.6).map((c) => c.cap)
  const unmatched = needs.filter((c) => !matched.includes(c))

  // --- Headline ---
  let headline
  if (isUser) {
    if (matched.length) headline = `Your ${listCaps(matched)} skills fill a gap in ${team.name}.`
    else if (evidence.length) headline = `You partly cover what ${team.name} needs: ${listCaps(needs)}.`
    else headline = `${team.name} mainly needs ${listCaps(needs)} — not your strongest area.`
  } else {
    if (matched.length) headline = `${given(user)} covers your team's missing ${listCaps(matched)}.`
    else if (evidence.length) headline = `${given(user)} partly covers ${listCaps(needs)}.`
    else headline = `${given(user)} doesn't cover your main gaps (${listCaps(needs)}).`
  }

  // --- Strong points ---
  const strengths = []
  for (const e of evidence.filter((x) => x.w >= 0.6)) {
    const sk = e.skills.map((s) => `“${s}”`).join(' + ')
    if (e.semantic) strengths.push({ kind: 'semantic', text: `${sk} on ${isUser ? 'your' : 'their'} profile ${e.skills.length > 1 ? 'show' : 'shows'} ${capLabel(e.cap)} experience — something ${theirTeam} is looking for.` })
    else strengths.push({ kind: 'skill', text: `${Who} ${isUser ? 'list' : 'lists'} ${sk} — direct evidence for ${capLabel(e.cap)}.` })
  }
  if (role === 1) strengths.push({ kind: 'role', text: isUser ? `You want the exact role they're recruiting: ${ROLES[team.needRole].label}.` : `Wants the exact role you're recruiting: ${ROLES[team.needRole].label}.` })
  if (goal === 1) strengths.push({ kind: 'goal', text: `Both sides want to ${GOALS[team.goal].label.toLowerCase()}.` })
  if (time === 1) strengths.push({ kind: 'time', text: `Same weekly commitment: ${TIMES[team.time].label}.` })
  if (novelty >= 0.6 && userStrong.length) strengths.push({ kind: 'novelty', text: `${isUser ? 'You bring' : 'Brings'} skills nobody on ${isUser ? 'the team' : 'your team'} has yet.` })

  // --- Worth discussing (gaps, mismatches, missing info) ---
  const discuss = []
  const missing = []
  if (unmatched.length && matched.length) discuss.push({ kind: 'gap', text: `${isUser ? 'You' : given(user)} ${isUser ? "don't" : "doesn't"} show ${listCaps(unmatched)} yet — ${isUser ? 'the team' : 'you'} may still need someone for it.` })
  if (goal === null) {
    const side = !team.goal ? (isUser ? `${team.name} hasn't` : "You haven't") : (isUser ? "You haven't" : `${given(user)} hasn't`)
    discuss.push({ kind: 'unknown', text: `${side} set a competition goal. Ask about ambition before committing.` })
    missing.push('Competition goal')
  } else if (goal < 0.7) discuss.push({ kind: 'mismatch', text: `Different goals: ${GOALS[user.goal].short.toLowerCase()} vs ${GOALS[team.goal].short.toLowerCase()}. Agree on how far you want to go.` })
  if (time === null) {
    const side = !team.time ? (isUser ? `${team.name} hasn't` : "You haven't") : (isUser ? "You haven't" : `${given(user)} hasn't`)
    discuss.push({ kind: 'unknown', text: `${side} said how many hours a week ${!team.time ? 'the team expects' : 'they can give'}.` })
    missing.push('Weekly time')
  } else if (time < 1) discuss.push({ kind: 'mismatch', text: `${isUser ? 'They expect' : 'You expect'} ${TIMES[team.time].label}/week; ${isUser ? 'you said' : `${given(user)} said`} ${TIMES[user.time].label}. Agree on workload early.` })
  if (role !== null && role < 1 && roleNote) discuss.push({ kind: 'mismatch', text: `${roleNote}. Clarify who does what.` })
  else if (roleUser !== null && roleUser < 0.5) discuss.push({ kind: 'mismatch', text: isUser ? `${team.name} mostly needs ${listCaps(needs)}; ${uRoles.length > 1 ? `none of the roles you want (${roleLabels(uRoles, ', ')}) is` : `the ${roleLabels(uRoles)} role you want isn't`} its focus.` : `${given(user)} wants to work as ${roleLabels(uRoles, ' or ')}, which isn't what your team needs most.` })
  if (!team.meeting) {
    discuss.push({ kind: 'unknown', text: isUser ? `${team.name} hasn't specified its meeting schedule. Confirm it before joining.` : "You haven't set a meeting schedule — candidates will ask." })
    missing.push('Meeting schedule')
  }
  if ((user.competitions?.length || 0) === 0) {
    if (user.projects?.length) discuss.push({ kind: 'exp', text: `${isUser ? 'Your' : 'Their'} first competition — ${isUser ? 'your' : 'their'} ${user.projects[0].kind.toLowerCase()} (“${user.projects[0].title}”) shows relevant work.` })
    else { discuss.push({ kind: 'unknown', text: `No projects or competitions listed — not scored down, but worth asking about.` }); missing.push('Projects / experience') }
  }
  if (!uRoles.length) missing.push('Preferred role')
  if (!user.cv) missing.push('CV')

  const level = levelOf(score)
  return {
    userId, teamId, score, level, criteria, criteriaA, fit: { a: a === null ? null : round3(a), b: round3(b) }, unknowns, needs, matched, evidence, headline,
    strengths: strengths.slice(0, 4), discuss: discuss.slice(0, 4), missing: uniq(missing),
    limitedInfo: !!(unknowns.length >= 2 || (!opts.ignoreSkip && opts.prefsSkipped)),
    fallback: !sem,
  }
}

/** Rank eligible profiles for a persona. Returns { ranked: [result], excluded, stats }. */
export function recommend(personaId, world) {
  if (personaId === 'u-quan') {
    const teamId = 't-nextwave'
    const { eligible, excluded } = filterCandidates(teamId, world)
    const ranked = eligible.map((uid) => scorePair(uid, teamId, world, 'team')).sort((a, b) => b.score - a.score)
    return { ranked, excluded, pool: eligible.length + excluded.length, profileKey: 'userId' }
  }
  const { eligible, excluded, blockedBy } = filterTeams(personaId, world)
  const ranked = eligible.map((tid) => scorePair(personaId, tid, world, 'user')).sort((a, b) => b.score - a.score)
  return { ranked, excluded, pool: eligible.length + excluded.length, blockedBy, profileKey: 'teamId' }
}

export const profileIdOf = (personaId, r) => (personaId === 'u-quan' ? r.userId : r.teamId)

/** Count of skills normalised (for the analysing screen). */
export function normalisationStats(personaId, world) {
  const ids = personaId === 'u-quan' ? BIC_POOL : Object.values(world.teams).flatMap((t) => t.members)
  const skills = ids.flatMap((id) => world.people[id].skills)
  const caps = new Set(skills.flatMap((s) => Object.keys(capsFrom([s], world.semantic))))
  return { skills: skills.length, caps: caps.size }
}

// --- AI Team Gap (SCR04) ------------------------------------------------------
export function teamGap(teamId, world, addUserId = null) {
  const team = world.teams[teamId]
  const t = addUserId ? { ...team, members: [...team.members, addUserId] } : team
  const tc = teamCaps(t, world)
  const comp = COMPETITIONS[team.competition]
  const rows = comp.focusCaps.map((c) => {
    const v = tc[c]
    if (v && v.w >= 0.6) return { cap: c, status: 'covered', who: uniq(v.who) }
    if (v && v.w > 0) return { cap: c, status: 'unknown', note: `Only “${uniq(v.skills).join(', ')}” listed — not enough detail to judge` }
    return { cap: c, status: 'missing' }
  })
  const lookingCaps = Object.keys(capsFrom(team.lookingFor, world.semantic))
  const missingCaps = rows.filter((r) => r.status === 'missing').map((r) => r.cap)
  const notCovered = rows.filter((r) => r.status !== 'covered').map((r) => r.cap)
  // The team's own "Looking for" order wins; otherwise the first clear gap.
  const piece = lookingCaps.find((c) => notCovered.includes(c)) || missingCaps[0] || notCovered[0] || null
  const strong = rows.filter((r) => r.status === 'covered').map((r) => r.cap)
  return { rows, missingCaps, piece, suggestedRole: piece ? CAP_TO_ROLE[piece] : null, strong, size: t.members.length, capacity: team.capacity }
}

// --- Natural-language preferences (rule-based extraction, FR03) ----------------
const RX = {
  prize: /(prize|win|top\s?\d|giải|vô địch|chiến thắng|nghiêm túc|serious|compete hard)/i,
  product: /(real product|startup|launch|sản phẩm thật|khởi nghiệp|keep (it )?running|ship)/i,
  learn: /(learn|gain experience|kinh nghiệm|học hỏi|first competition|lần đầu|improve)/i,
  roles: [
    ['data-analyst', /(data|dữ liệu|analy[sz]|phân tích)/i],
    ['designer', /(\bux\b|\bui\b|design|thiết kế)/i],
    ['developer', /(develop|coding|\bcode\b|lập trình|engineer)/i],
    ['researcher', /(research|nghiên cứu|survey|khảo sát)/i],
    ['marketing', /(marketing|content|brand|truyền thông)/i],
    ['finance', /(finance|tài chính)/i],
    ['pitch', /(pitch|thuyết trình|present)/i],
  ],
  traits: [
    ['Supportive team', /(supportive|friendly|thân thiện|hỗ trợ|kind)/i],
    ['Serious about it', /(serious|nghiêm túc|committed|cam kết)/i],
    ['Online-friendly', /(online|remote|trực tuyến)/i],
    ['Wants to grow', /(improve|grow|learn|học|cải thiện)/i],
  ],
  hours: /(\d{1,2})\s*(?:-|–|to|đến)?\s*(\d{1,2})?\s*(?:h\b|hrs?|hours?|giờ|tiếng)/i,
}

export function parseNote(text) {
  const out = { hits: [] }
  if (!text || text.trim().length < 8) return out
  const snip = (m) => (m ? m[0].trim() : '')
  const h = text.match(RX.hours)
  if (h) {
    const n = Math.max(+h[1], +(h[2] || 0))
    out.time = n <= 5 ? '2-5' : n <= 10 ? '6-10' : '10+'
    out.hits.push({ field: 'time', label: `${TIMES[out.time].label} / week`, phrase: snip(h) })
  }
  for (const g of ['prize', 'product', 'learn']) {
    const m = text.match(RX[g])
    if (m) { out.goal = g; out.hits.push({ field: 'goal', label: GOALS[g].label, phrase: snip(m) }); break }
  }
  for (const [r, rx] of RX.roles) {
    const m = text.match(rx)
    if (m) { out.role = r; out.hits.push({ field: 'role', label: ROLES[r].label, phrase: snip(m) }); break }
  }
  out.traits = RX.traits.filter(([, rx]) => rx.test(text)).map(([l]) => l).slice(0, 3)
  return out
}

// --- AI conversation starter (FR13) -------------------------------------------
export function icebreaker(result, world, perspective, tone = 'friendly') {
  const user = world.people[result.userId]
  const team = world.teams[result.teamId]
  const comp = COMPETITIONS[team.competition]
  const needs = listCaps(result.needs.slice(0, 2))
  const matchedSkills = uniq(result.evidence.filter((e) => e.w >= 0.6).flatMap((e) => e.skills)).slice(0, 3)
  const skillText = matchedSkills.length ? matchedSkills.join(', ') : user.skills.slice(0, 2).join(', ')
  const project = user.projects?.[0]
  const grounded = []
  let text
  if (perspective === 'user') {
    grounded.push(`Their need: ${needs}`, `Your skills: ${skillText}`)
    if (project) grounded.push(`Your ${project.kind.toLowerCase()}`)
    if (tone === 'friendly') {
      text = `Hi ${team.name}! I'm ${given(user)}, studying ${user.major} at ${user.school}. I saw you're looking for help with ${needs} — I've been working with ${skillText}${project ? ` (most recently on “${project.title}”)` : ''}. I'd love to hear more about your idea for ${comp.short} and how I could contribute. Would a quick call this week work?`
    } else {
      text = `Hi ${team.name}, ${given(user)} here. I can cover ${needs} (${skillText})${user.goal ? `, I want to ${GOALS[user.goal].label.toLowerCase()}` : ''}${user.time ? ` and can give ${TIMES[user.time].label} a week` : ''}. Open to a 15-minute call to check fit?`
    }
  } else {
    const leader = world.people[team.leader]
    const strong = teamGap(team.id, world).strong.slice(0, 2)
    grounded.push(`Their skills: ${skillText}`, `Your gap: ${needs}`)
    if (tone === 'friendly') {
      text = `Hi ${given(user)}! I'm ${given(leader)}, leading ${team.name} for ${comp.short}. Your experience with ${skillText} caught our eye — we're strong on ${listCaps(strong)} but need someone for ${needs}. Would you be up for a quick chat about our idea?`
    } else {
      text = `Hi ${given(user)}, ${given(leader)} from ${team.name} (${comp.short}). We need ${needs}; your ${skillText} looks like a fit. ${team.time ? `We plan ${TIMES[team.time].label}/week. ` : ''}Free for a 15-minute call?`
    }
  }
  return { text, grounded }
}
