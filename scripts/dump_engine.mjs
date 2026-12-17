// Dump JS engine results for backend/tests/test_parity.py (JS ↔ Python must agree).
// Usage: node scripts/dump_engine.mjs   → backend/tests/fixtures/js_engine.json
import { writeFileSync, mkdirSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'

const root = join(dirname(fileURLToPath(import.meta.url)), '..')
const E = await import(pathToFileURL(join(root, 'src/engine/matching.js')).href)
const { TEAMS, BIC_POOL } = await import(pathToFileURL(join(root, 'src/data/mock.js')).href)

export const SCENARIOS = {
  default: {},
  aiDown: { aiDown: true },
  linhSkipped: { prefsSkipped: { 'u-linh': true } },
  linhCustom: { prefs: { 'u-linh': { role: 'marketing', goal: 'learn', time: '2-5', note: '' } } },
  quanCustom: { prefs: { 'u-quan': { role: 'designer', goal: 'product', time: '10+', meeting: 'Sunday · online', note: '' } } },
  quanPartial: { prefs: { 'u-quan': { role: null, goal: null, time: null, meeting: '', note: '' } } },
  joined: { members: { 't-phoenix': ['u-thutrang', 'u-thanhhang', 'u-linh'] }, recruiting: { 't-byte': false }, closedReason: { 't-byte': 'filled' } },
}
const SKILLS = ['SQL', 'sql', 'phan tich du lieu', 'Phân tích dữ liệu', 'thiet ke do hoa', 'lap trinh', 'tai chinh', 'Teamwork',
  'lam viec nhom', 'Data storytelling', 'Cooking', 'Research', 'research', 'Kế toán', 'ke toan', 'Figma design', 'Reactjs', '']
const NOTES = ['Mình muốn tìm đội nghiêm túc, có thể dành khoảng 8 tiếng mỗi tuần.', 'I want a supportive team to learn UX, 3-5h a week',
  'Lần đầu đi thi, muốn học hỏi kinh nghiệm', 'We want to ship a real product and keep it running, 12 hrs', 'short', 'Mình code được React và Node',
  'Looking for online research partners to win top 3']

const out = { scenarios: {}, skills: {}, notes: {} }
for (const [name, state] of Object.entries(SCENARIOS)) {
  const w = E.buildWorld(state)
  const s = { recommend: {}, pairs: {}, gaps: {}, stats: {}, ice: {} }
  for (const p of ['u-linh', 'u-quan']) { s.recommend[p] = E.recommend(p, w); s.stats[p] = E.normalisationStats(p, w) }
  for (const tid of Object.keys(TEAMS)) {
    if (TEAMS[tid].competition === 'bic26') {
      s.gaps[tid] = E.teamGap(tid, w)
      s.gaps[`${tid}+u-linh`] = E.teamGap(tid, w, 'u-linh')
    }
    for (const uid of BIC_POOL) for (const persp of ['user', 'team']) s.pairs[`${uid}|${tid}|${persp}`] = E.scorePair(uid, tid, w, persp, { prefsSkipped: !!state.prefsSkipped })
  }
  for (const [uid, tid] of [['u-linh', 't-nextwave'], ['u-linh', 't-phoenix'], ['u-minhanh', 't-nextwave'], ['u-tuankiet', 't-lotus']])
    for (const persp of ['user', 'team']) for (const tone of ['friendly', 'direct'])
      s.ice[`${uid}|${tid}|${persp}|${tone}`] = E.icebreaker(E.scorePair(uid, tid, w, persp), w, persp, tone)
  out.scenarios[name] = { state, ...s }
}
for (const sk of SKILLS) out.skills[sk] = [E.skillPairs(sk, true), E.skillPairs(sk, false)]
for (const n of NOTES) out.notes[n] = E.parseNote(n)

const file = join(root, 'backend/tests/fixtures/js_engine.json')
mkdirSync(dirname(file), { recursive: true })
writeFileSync(file, JSON.stringify(out))
console.log(`wrote ${file}: ${Object.keys(out.scenarios).length} scenarios`)
