// Match features from docs/PROGRESS.md §6. All rule-based: no AI, and the matching
// engine (scores, ranking) is untouched. Pure functions only, so scripts/test_features.mjs can
// test them in Node. The state these read lives in the browser (see store.jsx, "local-only").
import { CAPS, PEOPLE, TEAMS, COMPETITIONS } from '../data/mock.js'
import { capsFrom, given, rolesOf } from '../engine/matching.js'

export const HOUR = 3600 * 1000
export const DAY = 24 * HOUR
export const PRIORITY_PER_DAY = 3 // §3.1: three priority interests a day
export const MATCH_TTL = 72 * HOUR // §3.8: someone has to start talking within 72 h
export const EXTEND_BY = 24 * HOUR // §3.8: each side may extend once
export const UNDO_MS = 5000 // §3.5: Interested can be undone for 5 s
export const CHECKIN_AFTER = 7 * DAY // §3.14

/** The demo clock: real time plus the "time travel" offset from the Demo panel. */
export const nowOf = (state) => Date.now() + (state?.clockOffset || 0)
const dayKey = (t) => { const d = new Date(t); return `${d.getFullYear()}-${d.getMonth()}-${d.getDate()}` }

/** Small stable hash, so every fictional profile gets the same made-up extras each time. */
export function hash(s) {
  let h = 2166136261
  for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619) }
  return h >>> 0
}
const pickBy = (id, salt, list) => list[hash(`${id}:${salt}`) % list.length]

/* ------------------------------------------------------------------ the two sides */
export const MY_TEAM = 't-nextwave'
/** The profile that stands for a persona in someone else's deck (Linh herself, Quân's team). */
export const selfIdOf = (persona) => (persona === 'u-quan' ? MY_TEAM : persona)
/** Which persona sits behind a profile id, if any (only the two demo personas are real). */
export const personaOfProfile = (id) => (id === 'u-linh' ? 'u-linh' : id === MY_TEAM ? 'u-quan' : null)
const entityOf = (id, world) => (TEAMS[id] ? world?.teams?.[id] || TEAMS[id] : world?.people?.[id] || PEOPLE[id])

/* ------------------------------------------------------------------ §3.1 priority interest */
export function prioritiesToday(state, persona, now = nowOf(state)) {
  const sent = state.priority?.[persona] || {}
  return Object.values(sent).filter((p) => dayKey(p.t) === dayKey(now)).length
}
export const priorityLeft = (state, persona, now) => Math.max(0, PRIORITY_PER_DAY - prioritiesToday(state, persona, now))

// Simulated: two fictional profiles already sent the personas a priority interest with a note.
// Both also like the persona back (likesUsers / likesTeams), so saying yes makes a match.
export const SIMULATED_PRIORITY = {
  'u-linh': { 't-phoenix': { note: 'Your Gen Z survey is exactly the market proof our export idea is missing.', anchor: 'project', simulated: true } },
  'u-quan': { 'u-minhanh': { note: 'Your restocking idea needs demand forecasting. I built one for a café chain.', anchor: 'project', simulated: true } },
}

/** A priority interest this persona received from `id` (simulated, or sent by the other persona). */
export function receivedPriority(state, persona, id) {
  const sim = SIMULATED_PRIORITY[persona]?.[id]
  if (sim) return sim
  const from = personaOfProfile(id)
  if (!from || from === persona) return null
  return state.priority?.[from]?.[selfIdOf(persona)] || null
}

/** Ids in a deck that sent this persona a priority interest, to put first. */
export function prioritySenders(state, persona, ids) {
  return ids.filter((id) => !!receivedPriority(state, persona, id))
}

export const ANCHORS = {
  skills: 'your skills',
  project: 'your projects',
  goal: 'your goal',
  prompt: 'your profile answer',
  meeting: 'your schedule',
}

/* ------------------------------------------------------------------ §3.6 profile prompts */
export const PROMPTS = [
  'The role I enjoy most in a team is…',
  'A project I\u2019m proud of…',
  'I work best when…',
  'What I want to learn from this competition…',
  'A team I\u2019d love to be part of…',
  'My most useful habit…',
  'Ask me about…',
  'The best team I\u2019ve been on…',
  'I\u2019m not the right fit if…',
  'Outside competitions, I…',
]
const SIM_ANSWERS = {
  0: ['Making sense of the numbers before we decide.', 'Turning a vague idea into a plan.', 'The one who keeps the deck honest.', 'Talking to users and bringing back quotes.'],
  1: ['A survey that changed what a club actually did.', 'A prototype that real people used for a month.', 'A financial model a mentor reused.'],
  2: ['There is a clear deadline and a shared doc.', 'We split work early and check in twice a week.', 'Someone challenges my first idea.'],
  3: ['How to pitch in five minutes without slides doing the talking.', 'How a real business decides with data.', 'Working with people outside my major.'],
  6: ['Excel shortcuts. Seriously.', 'Why most surveys ask the wrong question.', 'The bus app I redesigned.'],
  8: ['You want to meet every day.', 'Winning matters more than learning.'],
}
const HAND_PROMPTS = {
  'u-linh': [{ q: 0, a: 'Turning messy survey data into the one chart that settles a debate.' }, { q: 3, a: 'How to defend numbers in front of judges.' }, { q: 2, a: 'We agree on a deadline and meet twice a week.' }],
  [MY_TEAM]: [{ q: 4, a: 'A team that ships a pilot with real convenience stores.' }, { q: 2, a: 'Everyone owns one part and we review it on Saturday.' }, { q: 8, a: 'You only want to do slides.' }],
  't-phoenix': [{ q: 4, a: 'A team that proves demand before building anything.' }, { q: 2, a: 'Two evening calls a week, async the rest.' }],
  'u-minhanh': [{ q: 1, a: 'A churn model a café chain actually used.' }, { q: 0, a: 'The data person who also presents the findings.' }],
}
/** Up to 3 answered prompts: the persona's own (local state), hand-written, or simulated. */
export function promptsOf(id, state) {
  const own = state?.profile?.[personaOfProfile(id)]?.prompts
  if (own) return own.filter((p) => p.a?.trim())
  if (HAND_PROMPTS[id]) return HAND_PROMPTS[id]
  if (hash(`${id}:prompts`) % 4 === 0) return [] // not everyone fills these in
  const qs = Object.keys(SIM_ANSWERS).map(Number)
  const q1 = pickBy(id, 'q1', qs)
  const q2 = pickBy(id, 'q2', qs.filter((q) => q !== q1))
  return [q1, q2].map((q) => ({ q, a: pickBy(id, `a${q}`, SIM_ANSWERS[q]) }))
}

/* ------------------------------------------------------------------ §3.10 availability */
export const DAYS = ['mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun']
export const DAY_LABEL = { mon: 'Mon', tue: 'Tue', wed: 'Wed', thu: 'Thu', fri: 'Fri', sat: 'Sat', sun: 'Sun' }
export const PARTS = ['mor', 'aft', 'eve']
export const PART_LABEL = { mor: 'morning', aft: 'afternoon', eve: 'evening' }
export const slotLabel = (s) => { const [d, p] = s.split('-'); return `${DAY_LABEL[d]} ${PART_LABEL[p]}` }
const HAND_SLOTS = {
  'u-linh': ['tue-eve', 'thu-eve', 'sat-aft', 'sat-eve', 'sun-mor'],
  [MY_TEAM]: ['tue-eve', 'sat-mor', 'sat-eve', 'sun-aft'],
}
const DAY_WORDS = { mon: /\bmon/i, tue: /\btue/i, wed: /\bwed/i, thu: /\bthu/i, fri: /\bfri/i, sat: /\bsat/i, sun: /\bsun/i }
/** Slots from a meeting text like "Tue & Sat evenings · online" (null when it names no day). */
export function slotsFromMeeting(text) {
  if (!text) return null
  if (/daily/i.test(text)) return DAYS.slice(0, 5).map((d) => `${d}-eve`)
  const part = /morning/i.test(text) ? 'mor' : /afternoon/i.test(text) ? 'aft' : 'eve'
  const days = /weekday/i.test(text) ? DAYS.slice(0, 5) : DAYS.filter((d) => DAY_WORDS[d].test(text))
  return days.length ? days.map((d) => `${d}-${part}`) : null
}
/** Weekly free slots ("tue-eve"). Own (local) → hand-written → from the meeting text → simulated. */
export function slotsOf(id, state) {
  const own = state?.profile?.[personaOfProfile(id)]?.slots
  if (own) return own
  if (HAND_SLOTS[id]) return HAND_SLOTS[id]
  const fromText = TEAMS[id] ? slotsFromMeeting(TEAMS[id].meeting) : null
  if (fromText) return fromText
  const all = DAYS.flatMap((d) => PARTS.map((p) => `${d}-${p}`))
  const n = 3 + (hash(`${id}:n`) % 4)
  const out = new Set()
  for (let i = 0; out.size < n && i < 40; i++) out.add(all[hash(`${id}:s${i}`) % all.length])
  return all.filter((s) => out.has(s))
}
export const overlap = (a, b) => (a || []).filter((s) => (b || []).includes(s))

/* ------------------------------------------------------------------ §3.4 filters */
const SCHOOL_CITY = { NEU: 'Hà Nội', HUST: 'Hà Nội', FTU: 'Hà Nội', TMU: 'Hà Nội', 'VNU-UET': 'Hà Nội', BA: 'Hà Nội', UEH: 'TP. Hồ Chí Minh', UEL: 'TP. Hồ Chí Minh', HCMUT: 'TP. Hồ Chí Minh', UIT: 'TP. Hồ Chí Minh', RMIT: 'TP. Hồ Chí Minh', FPTU: 'Đà Nẵng', DUE: 'Đà Nẵng' }
export const CITIES = ['Hà Nội', 'TP. Hồ Chí Minh', 'Đà Nẵng']
export const cityOf = (id, world) => { const e = entityOf(id, world); return e?.location || SCHOOL_CITY[e?.school] || null }
/** 'online' | 'in-person' | 'mixed' | null */
export function workModeOf(id, world) {
  const e = entityOf(id, world)
  if (TEAMS[id]) {
    const t = e?.meeting || ''
    if (/online/i.test(t) && /in person/i.test(t)) return 'mixed'
    if (/online/i.test(t)) return 'online'
    if (/in person/i.test(t)) return 'in-person'
    return null
  }
  return pickBy(id, 'mode', ['online', 'in-person', 'mixed', 'mixed', null])
}
export const MODE_LABEL = { online: 'Online', 'in-person': 'In person', mixed: 'Online or in person' }
export const EMPTY_FILTERS = { city: null, mode: null, time: null, goal: null, role: null, slots2: false }
export const activeFilterCount = (f) => (f ? Object.values(f).filter(Boolean).length : 0)

/** Does a profile pass the quick filters? Unknown values pass (unknown never counts against, BR11). */
export function passesFilters(id, f, world, persona) {
  if (!f) return true
  const e = entityOf(id, world)
  if (!e) return false
  if (f.city && cityOf(id, world) && cityOf(id, world) !== f.city) return false
  if (f.mode) {
    const m = workModeOf(id, world)
    if (m && m !== 'mixed' && m !== f.mode) return false
  }
  if (f.time && e.time && e.time !== f.time) return false
  if (f.goal && e.goal && e.goal !== f.goal) return false
  if (f.role && persona === 'u-quan') { const r = rolesOf(e); if (r.length && !r.includes(f.role)) return false }
  if (f.role && persona !== 'u-quan' && e.needRole && e.needRole !== f.role) return false
  if (f.slots2 && TEAMS[id] && e.capacity - e.members.length < 2) return false
  return true
}

/* ------------------------------------------------------------------ §3.7 trust + completeness */
/** Rule-based badges. Email verification and reply speed are simulated for fictional profiles. */
export function trustBadges(id, world, state) {
  const e = entityOf(id, world)
  if (!e) return []
  const out = []
  if (TEAMS[id]) {
    const lead = entityOf(e.leader, world)
    if (lead?.school || e.school) out.push({ key: 'school', label: 'School email verified' })
    if ((e.projects || []).length) out.push({ key: 'track', label: 'Has a track record' })
  } else {
    if (e.school && hash(`${id}:verified`) % 5 !== 0) out.push({ key: 'school', label: 'School email verified' })
    const comps = (e.competitions || []).length
    if (comps >= 1) out.push({ key: 'comps', label: comps > 1 ? `${comps} competitions on Hustly` : '1 competition on Hustly' })
    if (e.cv) out.push({ key: 'cv', label: 'CV on file' })
  }
  if (replyFast(id, state)) out.push({ key: 'reply', label: 'Usually replies within a day' })
  return out
}
const replyFast = (id, state) => (personaOfProfile(id) ? true : hash(`${id}:reply`) % 3 !== 0)

/** How complete a person's profile is (0–100) and the next thing to add. */
export function completeness(id, world, state) {
  const e = entityOf(id, world)
  if (!e) return { pct: 0, next: null }
  const isTeam = !!TEAMS[id]
  const checks = isTeam
    ? [['bio', !!e.bio, 'a team description'], ['looking', (e.lookingFor || []).length > 0, 'what you\u2019re looking for'], ['role', !!e.needRole, 'the role you recruit for'], ['meeting', !!e.meeting || !!state?.profile?.[personaOfProfile(id)]?.slots, 'when you meet'], ['prompts', promptsOf(id, state).length >= 2, 'two profile answers']]
    : [['bio', !!e.bio, 'a short bio'], ['skills', (e.skills || []).length >= 3, 'at least 3 skills'], ['projects', (e.projects || []).length > 0, 'a project'], ['cv', !!e.cv, 'your CV'], ['prompts', promptsOf(id, state).length >= 2, 'two profile answers'], ['slots', slotsOf(id, state).length > 0, 'when you\u2019re free']]
  const done = checks.filter((c) => c[1]).length
  const missing = checks.find((c) => !c[1])
  return { pct: Math.round((done / checks.length) * 100), next: missing ? missing[2] : null }
}

/* ------------------------------------------------------------------ §3.8 match deadline */
/** When an unstarted match expires (null once someone has started talking). */
export function deadlineOf(m, state) {
  if (!m || m.status !== 'matched') return null
  const ext = state.extended?.[m.id] || {}
  return m.createdAt + MATCH_TTL + (ext.user ? EXTEND_BY : 0) + (ext.team ? EXTEND_BY : 0)
}
/** The match as the UI should see it: an unstarted match past its deadline reads as expired. */
export function withDeadline(m, state, now = nowOf(state)) {
  const due = deadlineOf(m, state)
  if (due === null || now < due) return m
  return { ...m, status: 'expired', expiredByTime: true, log: [...m.log, { t: due, text: 'Expired: nobody started the conversation within 72 hours' }] }
}
export const hoursLeft = (m, state, now = nowOf(state)) => { const d = deadlineOf(m, state); return d === null ? null : Math.max(0, Math.ceil((d - now) / HOUR)) }
export const canExtend = (m, state, persona) => m?.status === 'matched' && !state.extended?.[m.id]?.[persona === 'u-quan' ? 'team' : 'user']
export const leftText = (h) => (h === null ? '' : h >= 48 ? `${Math.floor(h / 24)} days left to reply` : h > 1 ? `${h} h left to reply` : 'Less than an hour left')

/* ------------------------------------------------------------------ §3.11 pair mode */
export const PAIR_FRIENDS = ['u-giabao', 'u-hoangnam', 'u-phuongthao'] // free candidates whose skills complement Linh
export const pairOf = (state) => state.pair?.['u-linh'] || null
/** What the friend adds that the team needs and Linh doesn't already cover. */
export function friendCovers(friendId, result, world) {
  const f = entityOf(friendId, world)
  if (!f || !result) return []
  const caps = capsFrom(f.skills || [])
  return (result.needs || []).filter((c) => !result.matched?.includes(c) && (caps[c]?.w || 0) >= 0.6)
}
/** Members as the UI should see them: a pair join adds the friend too (server mode only adds Linh). */
export function withPairMembers(state) {
  const extra = state.pairJoined || {}
  if (!Object.keys(extra).length) return state
  const members = { ...state.members }
  for (const [teamId, friend] of Object.entries(extra)) {
    const base = members[teamId] || TEAMS[teamId].members
    if (!base.includes(friend)) members[teamId] = [...base, friend]
  }
  return { ...state, members }
}

/* ------------------------------------------------------------------ §3.12 team votes */
const VOTERS = ['u-hamy', 'u-ducanh']
/** Shortlist votes for a candidate: simulated for Hà My and Đức Anh, real for Quân. */
export function votesFor(candidateId, score, state) {
  const sim = VOTERS.map((v) => {
    const lean = score >= 75 ? 'up' : score < 55 ? 'down' : hash(`${v}:${candidateId}`) % 2 ? 'up' : 'down'
    return { who: v, name: given(PEOPLE[v]), value: lean, simulated: true }
  })
  const mine = state.votes?.[candidateId] || null
  const all = [{ who: 'u-quan', name: 'You', value: mine }, ...sim]
  const up = all.filter((v) => v.value === 'up').length
  return { all, up, total: all.length, voted: all.filter((v) => v.value).length }
}

/* ------------------------------------------------------------------ §3.13 pause */
export const isPaused = (state, persona) => !!state.paused?.[persona]
/** Blocked either way, or the other side paused: never show this profile. */
export function isHiddenFor(state, persona, id) {
  if (state.blocked?.[persona]?.[id]) return true
  const other = personaOfProfile(id)
  if (other && other !== persona) {
    if (isPaused(state, other)) return true
    if (state.blocked?.[other]?.[selfIdOf(persona)]) return true
  }
  return false
}

/* ------------------------------------------------------------------ §3.9 nudges */
/**
 * Rule-based reminders for the bell and the Home banner, most urgent first.
 * `matches` are this persona's matches (already through withDeadline).
 */
export function nudgesFor({ state, persona, world, matches, now = nowOf(state), unseen = null }) {
  const out = []
  const nameOf = (m) => (persona === 'u-quan' ? given(entityOf(m.userId, world)) : entityOf(m.teamId, world).name)
  for (const m of matches) {
    if (m.status === 'matched') {
      const h = hoursLeft(m, state, now)
      if (h !== null && now - m.createdAt >= DAY) out.push({ key: `start:${m.id}`, tone: h <= 12 ? 'warning' : 'info', text: `${nameOf(m)} is waiting for you. ${leftText(h)}.`, to: `/match/connect/${encodeURIComponent(m.id)}`, rank: h })
    }
    if (m.status === 'invited') {
      const sent = [...m.log].reverse().find((l) => /invit/i.test(l.text))?.t || m.createdAt
      if (now - sent >= 2 * DAY) {
        out.push(persona === 'u-quan'
          ? { key: `inv:${m.id}`, tone: 'info', text: `${nameOf(m)} hasn\u2019t answered your invitation yet.`, to: `/match/connect/${encodeURIComponent(m.id)}`, rank: 60 }
          : { key: `inv:${m.id}`, tone: 'info', text: `${nameOf(m)} is waiting for you to accept their invitation.`, to: `/match/connect/${encodeURIComponent(m.id)}`, rank: 30 })
      }
    }
  }
  const comp = COMPETITIONS.bic26
  const deadline = dateOf(comp.deadline)
  const days = deadline === null ? null : Math.ceil((deadline - now) / DAY)
  const team = persona === 'u-quan' ? world.teams[MY_TEAM] : world.teamOf[persona] ? world.teams[world.teamOf[persona]] : null
  const short = team ? team.capacity - team.members.length : 1
  if (days !== null && days >= 0 && days <= 7 && short > 0 && (persona === 'u-quan' || !team)) {
    out.push({ key: 'deadline', tone: 'warning', text: persona === 'u-quan'
      ? `${days} day${days === 1 ? '' : 's'} left to register. Your team still needs ${short}.${unseen ? ` ${unseen} candidates not seen yet.` : ''}`
      : `${days} day${days === 1 ? '' : 's'} left to register and you don\u2019t have a team yet.${unseen ? ` ${unseen} teams not seen yet.` : ''}`, to: '/match/discover', rank: 20 })
  }
  const decided = state.decisions[persona] || {}
  for (const [id, p] of Object.entries(SIMULATED_PRIORITY[persona] || {})) {
    if (!decided[id] && !isHiddenFor(state, persona, id)) out.push({ key: `prio:${id}`, tone: 'success', text: `${entityOf(id, world).name} sent you a priority interest with a note.`, to: '/match/discover', rank: 40, id, note: p.note })
  }
  const other = persona === 'u-quan' ? 'u-linh' : 'u-quan'
  const real = state.priority?.[other]?.[selfIdOf(persona)]
  const otherId = selfIdOf(other)
  if (real && !decided[otherId]) out.push({ key: `prio:${otherId}`, tone: 'success', text: `${entityOf(otherId, world).name} sent you a priority interest with a note.`, to: '/match/discover', rank: 39, id: otherId, note: real.note })
  return out.sort((a, b) => a.rank - b.rank)
}

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']
/** "15 Jan 2027" → local midnight timestamp, or null. */
export function dateOf(text) {
  const [d, mon, y] = (text || '').split(' ')
  const m = MONTHS.indexOf(mon)
  return m < 0 ? null : new Date(Number(y), m, Number(d)).getTime()
}

/* ------------------------------------------------------------------ §3.14 check-in */
export function checkinDue(state, persona, matches, now = nowOf(state)) {
  if (state.checkin?.[persona]) return null
  const joined = matches.find((m) => m.status === 'joined')
  if (!joined) return null
  const at = [...joined.log].reverse().find((l) => /joined/i.test(l.text))?.t || joined.createdAt
  return now - at >= CHECKIN_AFTER ? joined : null
}
// Demo figure for the check-in result (fictional, labelled as such in the UI).
export const CHECKIN_DEMO_STAT = 92

/* ------------------------------------------------------------------ §3.15 report */
export const REPORT_REASONS = ['Fake or copied profile', 'Inappropriate content', 'Spam or advertising', 'Already in another team']

export const capLabel = (c) => CAPS[c]?.label || c
