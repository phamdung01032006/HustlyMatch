// Generate extra fictional people and teams → src/data/generated.js
// Usage: node scripts/gen_mock.mjs [candidates=100] [teams=100] [seed=2026]
// Same arguments → same file. Every name, school pairing and project here is invented.
// Skills come only from the vocabulary that has embeddings (backend/app/data/skill_caps.json)
// or from the fixed Hustlyspace tags, so the engine understands all of them.
import { writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const [N_CAND = 100, N_TEAMS = 100, SEED = 2026] = process.argv.slice(2).map(Number)
const root = join(dirname(fileURLToPath(import.meta.url)), '..')

// --- Deterministic random ---------------------------------------------------
let s = SEED >>> 0
const rnd = () => { s = (s + 0x6d2b79f5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296 }
const pick = (a) => a[Math.floor(rnd() * a.length)]
const chance = (p) => rnd() < p
const int = (lo, hi) => lo + Math.floor(rnd() * (hi - lo + 1))
const sample = (a, n) => { const c = [...a]; const out = []; while (out.length < n && c.length) out.push(c.splice(Math.floor(rnd() * c.length), 1)[0]); return out }
const weighted = (pairs) => { let r = rnd() * pairs.reduce((a, [, w]) => a + w, 0); for (const [v, w] of pairs) { if ((r -= w) < 0) return v } return pairs[0][0] }

// --- Vocabulary -------------------------------------------------------------
const ARCH = {
  'data-analyst': { skills: ['Python', 'SQL', 'SPSS', 'Power BI', 'Tableau', 'Excel', 'R programming', 'Thống kê', 'Phân tích dữ liệu', 'Machine learning', 'Data analysis'], majors: ['Data Science', 'Statistics', 'Information Systems', 'Economics', 'Applied Mathematics'], tags: ['Data analysis'] },
  researcher: { skills: ['Market research', 'Survey design', 'User interviews', 'Customer insight', 'Focus group', 'Nghiên cứu thị trường', 'Thiết kế khảo sát', 'Customer behavior analysis'], majors: ['Marketing', 'Sociology', 'Economics', 'Psychology'], tags: ['Market research', 'Research'] },
  business: { skills: ['Business model canvas', 'Lập kế hoạch kinh doanh', 'Business', 'Product roadmap', 'Quản lý dự án', 'Agile / Scrum'], majors: ['Business Administration', 'International Business', 'Management', 'Entrepreneurship'], tags: ['Business'] },
  marketing: { skills: ['Social media ads', 'Digital marketing', 'SEO', 'Copywriting', 'Xây dựng thương hiệu', 'Chạy quảng cáo Facebook', 'TikTok', 'Viết content', 'Video editing', 'Canva', 'Marketing'], majors: ['Marketing', 'Communications', 'Media Studies', 'Public Relations'], tags: ['Marketing'] },
  developer: { skills: ['React', 'Node.js', 'Java', 'Flutter', 'Backend', 'Lập trình web', 'Python', 'Jira'], majors: ['Computer Science', 'Software Engineering', 'Information Technology', 'Computer Engineering'], tags: ['Technology'] },
  designer: { skills: ['Figma', 'Prototyping', 'Thiết kế UI/UX', 'Adobe Illustrator', 'Thiết kế đồ họa', 'UX research', 'Canva'], majors: ['Digital Design', 'Graphic Design', 'Multimedia', 'Architecture'], tags: ['Design'] },
  finance: { skills: ['Financial modeling', 'Excel modeling', 'Kế toán', 'Định giá doanh nghiệp', 'Mô hình tài chính', 'Finance', 'Excel'], majors: ['Finance', 'Banking & Finance', 'Accounting', 'Economics'], tags: ['Finance'] },
  pitch: { skills: ['Public speaking', 'Pitch decks', 'Thuyết trình', 'Kỹ năng trình bày', 'Presentation'], majors: ['Business Administration', 'Communications', 'International Business', 'Law'], tags: ['Presentation'] },
}
const ROLE_KEYS = Object.keys(ARCH)
const ROLE_WEIGHTS = [['data-analyst', 16], ['researcher', 10], ['business', 14], ['marketing', 16], ['developer', 16], ['designer', 10], ['finance', 10], ['pitch', 8]]
const SOFT = ['Teamwork', 'Làm việc nhóm', 'Leadership', 'Giao tiếp', 'Time management']

const SCHOOLS = [['NEU', 'Hà Nội'], ['HUST', 'Hà Nội'], ['FTU', 'Hà Nội'], ['TMU', 'Hà Nội'], ['VNU-UET', 'Hà Nội'], ['BA', 'Hà Nội'], ['UEH', 'TP. Hồ Chí Minh'], ['UEL', 'TP. Hồ Chí Minh'], ['HCMUT', 'TP. Hồ Chí Minh'], ['UIT', 'TP. Hồ Chí Minh'], ['RMIT', 'TP. Hồ Chí Minh'], ['FPTU', 'Đà Nẵng'], ['DUE', 'Đà Nẵng']]
const FAMILY = ['Nguyễn', 'Trần', 'Lê', 'Phạm', 'Hoàng', 'Huỳnh', 'Phan', 'Vũ', 'Võ', 'Đặng', 'Bùi', 'Đỗ', 'Hồ', 'Ngô', 'Dương', 'Lý', 'Trịnh', 'Đinh', 'Mai', 'Tạ', 'Lương', 'Cao', 'Vương', 'Châu']
const MIDDLE = ['Văn', 'Thị', 'Minh', 'Thu', 'Ngọc', 'Quốc', 'Gia', 'Hải', 'Thanh', 'Bảo', 'Đức', 'Khánh', 'Phương', 'Tuấn', 'Hoàng', 'Anh', 'Kim', 'Thùy', 'Xuân', 'Hữu', 'Diệu', 'Nhật']
const GIVEN = ['An', 'Bình', 'Châu', 'Dũng', 'Giang', 'Hà', 'Hải', 'Hạnh', 'Hiếu', 'Hòa', 'Huy', 'Hương', 'Khang', 'Khoa', 'Lam', 'Linh', 'Long', 'Mai', 'Minh', 'My', 'Nam', 'Ngân', 'Nghĩa', 'Ngọc', 'Nhi', 'Phong', 'Phúc', 'Quang', 'Quyên', 'Sơn', 'Tâm', 'Thảo', 'Thịnh', 'Trâm', 'Trí', 'Trung', 'Tú', 'Uyên', 'Vân', 'Việt', 'Vy', 'Yến', 'Đạt', 'Duy', 'Hân', 'Kiên', 'Lộc', 'Oanh']
const YEARS = ['1st year', '2nd year', '3rd year', '4th year']
const ACCENTS = ['sky', 'sun', 'blush', 'lilac', 'sage']

const BIOS = {
  'data-analyst': ['I like finding the one chart that changes a decision.', 'Dashboards, SQL and a lot of coffee.', 'I want my analysis used by a real business, not just graded.'],
  researcher: ['I talk to customers before anyone writes a line of code.', 'Surveys, interviews, and making sense of what people actually do.', 'Curious about why people buy what they buy.'],
  business: ['I turn ideas into a plan someone would fund.', 'Business models and roadmaps are my thing.', 'I like keeping a team on schedule and on scope.'],
  marketing: ['Short-form video and brand voice.', 'I grow pages from zero, mostly on TikTok and Facebook.', 'Copy that people actually read.'],
  developer: ['I ship prototypes fast and fix them later.', 'Full-stack, happiest when something is live.', 'Mobile apps and the backend behind them.'],
  designer: ['I sketch flows on paper before opening Figma.', 'Clean interfaces, tested with real users.', 'Brand identity and UI, mostly in Figma and Illustrator.'],
  finance: ['Spreadsheets are my love language.', 'Unit economics first, then the story.', 'I make sure the numbers in a pitch hold up.'],
  pitch: ['I like being the one on stage.', 'I turn a messy idea into a five-minute story.', 'Debate club, now pitching.'],
}
const PROJECTS = {
  'data-analyst': ['Sales dashboard for a campus café', 'Student spending survey analysis', 'Churn model for a gym chain', 'Traffic data study for Hà Nội buses'],
  researcher: ['Gen Z coffee habits survey', 'Interviews with street-food vendors', 'Focus groups on second-hand fashion', 'Market sizing for pet care apps'],
  business: ['Business plan for a laundry startup', 'Go-to-market for a tutoring app', 'Roadmap for a student union app'],
  marketing: ['TikTok channel for a local bakery', 'Facebook ads for a bookstore', 'Rebrand of a student club'],
  developer: ['Campus event web app', 'Flutter app for bike rentals', 'Backend for a food-ordering bot'],
  designer: ['Redesign of a bus-ticket app', 'Brand kit for a tea shop', 'UX study of an e-wallet'],
  finance: ['Valuation of a listed retailer', 'Financial model for a café chain', 'Budget plan for a student event'],
  pitch: ['Startup pitch day speaker', 'Debate tournament semi-finalist', 'Club fundraising pitch'],
}
const KINDS = ['Class project', 'Side project', 'Volunteer', 'Internship']
const COMPS = ['Data Hackathon 2025', 'Startup Pitch Day 2025', 'Marketing Arena 2025', 'Finance Case 2025', 'Code Camp 2025', 'UX Challenge 2025', 'Business Case 2024']

const TEAM_A = ['Blue', 'Red', 'Golden', 'Silver', 'Green', 'Bright', 'Bold', 'Swift', 'Quiet', 'Rising', 'Little', 'Wild', 'Urban', 'Lunar', 'Solar', 'Coral', 'Bamboo', 'Lotus', 'Jade', 'Ember', 'Echo', 'Nova', 'Hanoi', 'Saigon', 'Delta', 'River', 'Paddy', 'Pho', 'Banh Mi', 'Sapa']
const TEAM_B = ['Labs', 'Studio', 'Crew', 'Collective', 'Works', 'Squad', 'Lab', 'Makers', 'Ventures', 'Builders', 'Minds', 'Hub', 'Forge', 'Sparks', 'Bridge', 'Compass', 'Kite', 'Lantern', 'Harbor', 'Orbit']
const TEAM_IDEAS = ['Smart restocking for street-side grocery stores.', 'A booking app for neighbourhood barbers.', 'Second-hand textbook marketplace for students.', 'Food-waste deals from bakeries at closing time.', 'Micro-insurance for motorbike drivers.', 'An app that helps farmers sell directly to cafés.', 'Shared study rooms you can book by the hour.', 'Eco packaging for bubble-tea shops.', 'A loyalty wallet for small cafés.', 'Tourism guide run by local students.', 'Budget tracker for first-year students.', 'Ride-sharing to the university for nearby students.', 'Online English speaking club with peer tutors.', 'Healthy lunch subscriptions for office workers.', 'Repair-and-resell service for old phones.']
const MEETINGS = ['Tue & Sat evenings · online', 'Sunday mornings', 'Weekday evenings · online', 'Daily 15-min stand-up', 'Thursday evenings', 'Saturday afternoons · in person', 'Mon & Wed evenings']
const GOALS = [['prize', 4], ['learn', 3], ['product', 2]]
const TIMES = [['6-10', 4], ['2-5', 3], ['10+', 2]]

// --- Builders ---------------------------------------------------------------
const usedNames = new Set()
function person(id, roleKey, extra = {}) {
  let name
  do name = `${pick(FAMILY)} ${pick(MIDDLE)} ${pick(GIVEN)}`; while (usedNames.has(name))
  usedNames.add(name)
  const parts = name.split(' ')
  const initials = (parts.at(-2)[0] + parts.at(-1)[0]).toUpperCase()
  const [school, location] = pick(SCHOOLS)
  const a = ARCH[roleKey]
  // 2–3 skills from their main area, sometimes one from a second area, rarely a soft skill.
  const second = ARCH[pick(ROLE_KEYS.filter((r) => r !== roleKey))]
  const skills = [...sample(a.skills, int(2, 3)), ...(chance(0.45) ? sample(second.skills, 1) : []), ...(chance(0.12) ? [pick(SOFT)] : [])]
  const nProjects = weighted([[0, 3], [1, 5], [2, 2]])
  return {
    id, name, initials, school, major: pick(a.majors), year: pick(YEARS), location, accent: pick(ACCENTS),
    bio: chance(0.85) ? pick(BIOS[roleKey]) : '',
    skills: [...new Set(skills)],
    projects: sample(PROJECTS[roleKey], nProjects).map((title) => ({ title, kind: pick(KINDS), note: skills.slice(0, 2).join(' · ') })),
    competitions: chance(0.4) ? sample(COMPS, int(1, 2)) : [],
    eligible: true,
    role: chance(0.88) ? roleKey : null,
    goal: chance(0.9) ? weighted(GOALS) : null,
    time: chance(0.88) ? weighted(TIMES) : null,
    cv: chance(0.6),
    ...(chance(0.4) ? { facebook: `https://www.facebook.com/hustlymatch.demo.${id.slice(2)}` } : {}),
    ...extra,
  }
}

const pad = (n) => String(n).padStart(3, '0')
const PEOPLE = {}
const POOL = []

// Candidates registered for BIC 2026 who don't have a team yet.
for (let i = 1; i <= N_CAND; i++) {
  const id = `u-c${pad(i)}`
  PEOPLE[id] = person(id, weighted(ROLE_WEIGHTS), { eligible: chance(0.95) })
  POOL.push(id)
}
// A few candidates are already interested in The Next Wave (simulated, like Minh Anh).
for (const id of sample(POOL.filter((x) => PEOPLE[x].eligible), 4)) PEOPLE[id].likesTeams = ['t-nextwave']

const TEAMS = {}
const usedTeamNames = new Set(['The Next Wave', 'Team Phoenix', 'Byte Brigade', 'Mekong Makers', 'Orbit Studio', 'Lotus Labs', 'Saigon Signal', 'Northstar', 'Paper Planes', 'Pixel Pushers'])
for (let i = 1; i <= N_TEAMS; i++) {
  const id = `t-g${pad(i)}`
  let name
  do name = `${pick(TEAM_A)} ${pick(TEAM_B)}`; while (usedTeamNames.has(name))
  usedTeamNames.add(name)
  const competition = i % 12 === 0 ? 'uxs26' : 'bic26'
  const capacity = competition === 'uxs26' ? 3 : pick([3, 4, 4, 4])
  // Most teams are recruiting with free slots; some are full or closed (filtered out by BR02).
  const state = weighted([['open', 86], ['full', 8], ['closed', 6]])
  const size = state === 'full' ? capacity : int(1, capacity - 1)
  // A team has a focus (e.g. a tech-heavy team) so it has real gaps to fill.
  const focus = sample(ROLE_KEYS, 2)
  const members = []
  for (let m = 1; m <= size; m++) {
    const mid = `u-${id.slice(2)}m${m}`
    PEOPLE[mid] = person(mid, m <= 2 ? focus[m - 1] : weighted(ROLE_WEIGHTS))
    members.push(mid)
  }
  const missing = ROLE_KEYS.filter((r) => !focus.includes(r))
  const needRole = chance(0.82) ? pick(missing) : null
  const tagRoles = needRole ? [needRole, ...(chance(0.5) ? [pick(missing.filter((r) => r !== needRole))] : [])] : sample(missing, int(1, 2))
  const lookingFor = [...new Set(tagRoles.map((r) => pick(ARCH[r].tags)))]
  const words = name.split(' ')
  const [school] = pick(SCHOOLS)
  TEAMS[id] = {
    id, name, initials: (words[0][0] + words.at(-1)[0]).toUpperCase(), competition, school,
    major: PEOPLE[members[0]].major, accent: pick(ACCENTS),
    leader: members[0], members, capacity, recruiting: state !== 'closed',
    lookingFor, needRole, goal: chance(0.88) ? weighted(GOALS) : null, time: chance(0.85) ? weighted(TIMES) : null,
    meeting: chance(0.7) ? pick(MEETINGS) : null,
    bio: pick(TEAM_IDEAS), projects: chance(0.25) ? [`${pick(COMPS)} — finalist`] : [],
  }
}
// Some open BIC teams already liked Linh (simulated reciprocal interest, like Phoenix).
const openBic = Object.values(TEAMS).filter((t) => t.competition === 'bic26' && t.recruiting && t.members.length < t.capacity)
for (const t of sample(openBic, 8)) t.likesUsers = ['u-linh']

const header = `// GENERATED by scripts/gen_mock.mjs (${N_CAND} candidates, ${N_TEAMS} teams, seed ${SEED}). Do not edit by hand.
// Every person, team and project here is fictional.
`
const body = `export const GEN_PEOPLE = ${JSON.stringify(PEOPLE, null, 1)}\n\nexport const GEN_TEAMS = ${JSON.stringify(TEAMS, null, 1)}\n\nexport const GEN_POOL = ${JSON.stringify(POOL)}\n`
writeFileSync(join(root, 'src/data/generated.js'), header + body)
const members = Object.keys(PEOPLE).length - POOL.length
console.log(`wrote src/data/generated.js: ${POOL.length} candidates, ${Object.keys(TEAMS).length} teams (${members} team members), ${openBic.length} open BIC teams`)
