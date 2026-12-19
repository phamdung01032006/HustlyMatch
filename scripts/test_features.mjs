// Tests for the match features (docs/PROGRESS.md §6): src/state/extras.js and the reducer.
// Usage: node scripts/test_features.mjs   (bundles store.jsx with esbuild, which Vite already ships)
import { build } from 'esbuild'
import { mkdirSync, mkdtempSync, writeFileSync, rmSync } from 'node:fs'
import { join, dirname } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'
import assert from 'node:assert/strict'

const root = join(dirname(fileURLToPath(import.meta.url)), '..')
// Inside node_modules so the bundle can still import react from the project
mkdirSync(join(root, 'node_modules/.cache'), { recursive: true })
const dir = mkdtempSync(join(root, 'node_modules/.cache/hm-test-'))
const entry = join(dir, 'entry.mjs')
writeFileSync(entry, `
export * from ${JSON.stringify(join(root, 'src/state/extras.js'))}
export { reducer, initialState, matchesFor } from ${JSON.stringify(join(root, 'src/state/store.jsx'))}
export { buildWorld, recommend, scorePair } from ${JSON.stringify(join(root, 'src/engine/matching.js'))}
`)
const out = join(dir, 'bundle.mjs')
await build({ entryPoints: [entry], bundle: true, platform: 'node', format: 'esm', outfile: out, jsx: 'automatic', define: { 'import.meta.env': '{}' }, external: ['react', 'react/*', 'react-dom', 'motion', 'motion/*'], logLevel: 'error' })
const X = await import(pathToFileURL(out).href)
rmSync(dir, { recursive: true, force: true })

let passed = 0
const test = (name, fn) => {
  try { fn(); passed++ } catch (e) { console.error(`FAIL ${name}\n  ${e.message}`); process.exitCode = 1 }
}
const { reducer, initialState, DAY, HOUR } = X
const run = (s, ...actions) => actions.reduce((acc, a) => reducer(acc, a), s)
const fresh = (persona = 'u-linh') => ({ ...initialState(), persona, signedIn: true })
const withQueue = (s, ids, persona = s.persona) => run(s, { type: 'queue', ids, persona })

// §3.1 priority interest
test('three priority interests a day, reset the next day', () => {
  let s = fresh()
  for (const id of ['t-a', 't-b', 't-c']) s = run(s, { type: 'priority', id, note: 'hi' })
  assert.equal(X.priorityLeft(s, 'u-linh'), 0)
  s = run(s, { type: 'clock', add: DAY })
  assert.equal(X.priorityLeft(s, 'u-linh'), 3)
})
test('priority to the other persona puts you next in their deck', () => {
  let s = fresh('u-quan')
  s = withQueue(s, ['u-minhanh', 'u-giabao', 'u-linh'])
  s = run(s, { type: 'persona', id: 'u-linh' }, { type: 'priority', id: 't-nextwave', note: 'pick me' })
  assert.deepEqual(s.queue['u-quan'].ids.slice(0, 2), ['u-linh', 'u-minhanh'])
  assert.equal(X.receivedPriority(s, 'u-quan', 'u-linh').note, 'pick me')
})
test('simulated priorities exist for both personas', () => {
  const s = fresh()
  assert.ok(X.receivedPriority(s, 'u-linh', 't-phoenix'))
  assert.ok(X.receivedPriority(s, 'u-quan', 'u-minhanh'))
  assert.equal(X.receivedPriority(s, 'u-linh', 't-byte'), null)
})

// §3.5 undo interest + deck advance with filters
test('decide moves a filtered-ahead card to the deck position', () => {
  let s = withQueue(fresh(), ['t-a', 't-b', 't-c'])
  s = run(s, { type: 'decide', id: 't-c', decision: 'skipped' })
  assert.deepEqual(s.queue['u-linh'], { ...s.queue['u-linh'], ids: ['t-c', 't-a', 't-b'], pos: 1 })
})
test('undoInterest brings the card back and forgets the decision', () => {
  let s = withQueue(fresh(), ['t-a', 't-b'])
  s = run(s, { type: 'decide', id: 't-a', decision: 'interested' }, { type: 'undoInterest', id: 't-a' })
  assert.equal(s.queue['u-linh'].pos, 0)
  assert.equal(s.queue['u-linh'].ids[0], 't-a')
  assert.equal(s.decisions['u-linh']['t-a'], undefined)
})

// §3.8 deadline
test('an unstarted match expires after 72 h; each side can extend once', () => {
  let s = fresh()
  s = run(s, { type: 'decide', id: 't-phoenix', decision: 'interested', mutual: { userId: 'u-linh', teamId: 't-phoenix' } })
  const id = 'u-linh__t-phoenix'
  assert.equal(X.matchesFor(s, 'u-linh')[0].status, 'matched')
  s = run(s, { type: 'clock', add: 71 * HOUR })
  assert.equal(X.hoursLeft(s.matches[id], s), 1)
  s = run(s, { type: 'extend', id })
  assert.equal(X.canExtend(s.matches[id], s, 'u-linh'), false)
  assert.equal(X.canExtend(s.matches[id], s, 'u-quan'), true)
  s = run(s, { type: 'clock', add: 23 * HOUR })
  assert.equal(X.matchesFor(s, 'u-linh')[0].status, 'matched')
  s = run(s, { type: 'clock', add: 2 * HOUR })
  assert.equal(X.matchesFor(s, 'u-linh')[0].status, 'expired')
})
test('a match where someone started talking never expires', () => {
  let s = fresh()
  s = run(s, { type: 'decide', id: 't-phoenix', decision: 'interested', mutual: { userId: 'u-linh', teamId: 't-phoenix' } }, { type: 'matchStatus', id: 'u-linh__t-phoenix', status: 'connecting' }, { type: 'clock', add: 30 * DAY })
  assert.equal(X.matchesFor(s, 'u-linh')[0].status, 'connecting')
})

// §3.9 nudges
test('reminder after 24 h without a conversation', () => {
  let s = fresh()
  s = run(s, { type: 'decide', id: 't-phoenix', decision: 'interested', mutual: { userId: 'u-linh', teamId: 't-phoenix' } })
  const world = X.buildWorld(s)
  const none = X.nudgesFor({ state: s, persona: 'u-linh', world, matches: X.matchesFor(s, 'u-linh') })
  assert.ok(!none.some((n) => n.key.startsWith('start:')))
  s = run(s, { type: 'clock', add: 25 * HOUR })
  const some = X.nudgesFor({ state: s, persona: 'u-linh', world, matches: X.matchesFor(s, 'u-linh') })
  assert.ok(some.some((n) => n.key === 'start:u-linh__t-phoenix'))
})

// §3.10 availability
test('meeting text → slots', () => {
  assert.deepEqual(X.slotsFromMeeting('Tue & Sat evenings · online'), ['tue-eve', 'sat-eve'])
  assert.deepEqual(X.slotsFromMeeting('Sunday mornings'), ['sun-mor'])
  assert.equal(X.slotsFromMeeting('Weekly'), null)
  assert.deepEqual(X.overlap(['a', 'b'], ['b', 'c']), ['b'])
})
test('own slots override the defaults', () => {
  const s = run(fresh(), { type: 'profile', patch: { slots: ['mon-mor'] } })
  assert.deepEqual(X.slotsOf('u-linh', s), ['mon-mor'])
})

// §3.4 filters
test('filters hide mismatches but keep unknown values', () => {
  const w = X.buildWorld(fresh())
  assert.equal(X.passesFilters('t-phoenix', { city: 'Hà Nội' }, w, 'u-linh'), true) // FTU → Hà Nội
  assert.equal(X.passesFilters('t-mekong', { city: 'Hà Nội' }, w, 'u-linh'), false) // UEH → HCMC
  assert.equal(X.passesFilters('t-lotus', { time: '10+' }, w, 'u-linh'), true) // time not set → shown
  assert.equal(X.passesFilters('t-nextwave', { slots2: true }, w, 'u-linh'), false) // 3/4
})

// §3.11 pair
test('a pair joins together and needs two slots', () => {
  let s = run(fresh(), { type: 'pair', friendId: 'u-giabao' })
  s = run(s, { type: 'decide', id: 't-phoenix', decision: 'interested', mutual: { userId: 'u-linh', teamId: 't-phoenix' } }, { type: 'join', id: 'u-linh__t-phoenix' })
  const w = X.buildWorld(X.withPairMembers(s))
  assert.deepEqual(w.teams['t-phoenix'].members.slice(-2), ['u-linh', 'u-giabao'])
  assert.equal(s.pairJoined['t-phoenix'], 'u-giabao')
  assert.equal(w.teamOf['u-giabao'], 't-phoenix')
  let t = run(fresh(), { type: 'pair', friendId: 'u-giabao' })
  t = run(t, { type: 'decide', id: 't-nextwave', decision: 'interested', mutual: { userId: 'u-linh', teamId: 't-nextwave' } }, { type: 'join', id: 'u-linh__t-nextwave' })
  assert.equal(t.matches['u-linh__t-nextwave'].status, 'expired') // 3/4: no room for two
})

// §3.12 votes, §3.13 pause, §3.15 block
test('votes count the leader and the simulated members', () => {
  let s = fresh('u-quan')
  const before = X.votesFor('u-minhanh', 89, s)
  assert.equal(before.up, 2)
  s = run(s, { type: 'vote', id: 'u-minhanh', value: 'up' })
  assert.equal(X.votesFor('u-minhanh', 89, s).up, 3)
  s = run(s, { type: 'vote', id: 'u-minhanh', value: 'up' }) // pressing again clears it
  assert.equal(X.votesFor('u-minhanh', 89, s).up, 2)
})
test('pause and block hide profiles both ways', () => {
  let s = run(fresh(), { type: 'pause', value: true })
  assert.equal(X.isHiddenFor(s, 'u-quan', 'u-linh'), true)
  s = run(fresh('u-quan'), { type: 'block', id: 'u-linh' })
  assert.equal(X.isHiddenFor(s, 'u-quan', 'u-linh'), true)
  assert.equal(X.isHiddenFor(s, 'u-linh', 't-nextwave'), true)
  s = run(s, { type: 'unblock', id: 'u-linh' })
  assert.equal(X.isHiddenFor(s, 'u-linh', 't-nextwave'), false)
})

// §3.7, §3.14
test('completeness and check-in', () => {
  const s = fresh()
  const w = X.buildWorld(s)
  const c = X.completeness('u-linh', w, s)
  assert.ok(c.pct > 50 && c.pct <= 100)
  assert.ok(X.trustBadges('u-linh', w, s).length > 0)
  let t = run(s, { type: 'decide', id: 't-phoenix', decision: 'interested', mutual: { userId: 'u-linh', teamId: 't-phoenix' } }, { type: 'join', id: 'u-linh__t-phoenix' })
  assert.equal(X.checkinDue(t, 'u-linh', X.matchesFor(t, 'u-linh')), null)
  t = run(t, { type: 'clock', add: 7 * DAY })
  assert.ok(X.checkinDue(t, 'u-linh', X.matchesFor(t, 'u-linh')))
  t = run(t, { type: 'checkin', value: 'good' })
  assert.equal(X.checkinDue(t, 'u-linh', X.matchesFor(t, 'u-linh')), null)
})

// The demo order the engine gives is unchanged by these features
test('demo ranking: Linh → Phoenix, Next Wave; Quân → Minh Anh, Linh', () => {
  const s = { ...fresh(), prefs: { 'u-linh': { role: ['data-analyst'], goal: 'prize', time: '6-10', note: '' }, 'u-quan': null } }
  const w = X.buildWorld(s)
  assert.deepEqual(X.recommend('u-linh', w).ranked.slice(0, 2).map((r) => r.teamId), ['t-phoenix', 't-nextwave'])
  assert.deepEqual(X.recommend('u-quan', w).ranked.slice(0, 2).map((r) => r.userId), ['u-minhanh', 'u-linh'])
})

console.log(`${passed} feature tests passed${process.exitCode ? ', some FAILED' : ''}`)
