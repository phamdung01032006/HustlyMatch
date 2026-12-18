// ---------------------------------------------------------------------------
// MOCK DATA LAYER — every person, team and number here is fictional.
// Shapes mirror the Hustlyspace profile fields listed in the plan (AS-IS) plus
// the new matching fields (role, goal, weekly time). Swap this file for API
// calls later: the engine only reads these shapes.
// Extra generated people and teams (scripts/gen_mock.mjs) are merged in below.
// ---------------------------------------------------------------------------
import { GEN_PEOPLE, GEN_TEAMS, GEN_POOL } from './generated.js'

/** Canonical capabilities the engine reasons about. */
export const CAPS = {
  strategy: { label: 'Business strategy', short: 'Strategy' },
  marketing: { label: 'Marketing', short: 'Marketing' },
  research: { label: 'Market research', short: 'Research' },
  data: { label: 'Data analysis', short: 'Data' },
  finance: { label: 'Finance', short: 'Finance' },
  pitch: { label: 'Pitching', short: 'Pitching' },
  tech: { label: 'Technology', short: 'Tech' },
  design: { label: 'UI/UX design', short: 'Design' },
  product: { label: 'Product management', short: 'Product' },
  content: { label: 'Content', short: 'Content' },
}

/**
 * Free-text skills ("SPSS", "Figma") are mapped to capabilities offline by a sentence
 * embedding model: see scripts/build_skill_caps.py → backend/app/data/skill_caps.json.
 *
 * Hustlyspace's fixed tag vocabulary (profile skillsets / "Looking for") keeps hand-set
 * weights: a bare category tag is weaker evidence than a named skill. Weight < 0.6 =
 * weak evidence (shown as "Unknown" in Team Gap).
 */
export const LITERAL_TAGS = {
  'Market research': [['research', 1]],
  'Data analysis': [['data', 1]],
  Marketing: [['marketing', 1]],
  Finance: [['finance', 1]],
  Business: [['strategy', 0.6]],
  Design: [['design', 0.7]],
  Technology: [['tech', 0.7]],
  Research: [['research', 0.4]],
  Presentation: [['pitch', 0.7]],
}

/**
 * Soft skills map to no capability (BR10: no skill is inferred without evidence).
 * A fixed list, because no embedding model separated them reliably (docs/EMBEDDING_MODEL.md §8).
 * Matched after lower-casing and removing Vietnamese diacritics.
 */
export const SOFT_SKILLS = [
  'Teamwork', 'Làm việc nhóm', 'Leadership', 'Lãnh đạo', 'Communication', 'Giao tiếp',
  'Chăm chỉ', 'Hard-working', 'Time management', 'Quản lý thời gian', 'Problem solving',
  'Giải quyết vấn đề', 'Critical thinking', 'Tư duy phản biện', 'Chịu được áp lực',
  'Adaptability', 'Creativity', 'Sáng tạo', 'Teamwork skills', 'Kỹ năng mềm',
]

/** Naive keyword rules — the fallback when AI is unavailable (NFR08). */
export const KEYWORDS = {
  data: ['data'],
  research: ['research'],
  marketing: ['marketing'],
  tech: ['technology', 'developer', 'code'],
  design: ['design', 'ux'],
  finance: ['finance', 'financial'],
  pitch: ['pitch', 'presentation'],
  strategy: ['business', 'strategy'],
  content: ['content'],
  product: ['product'],
}

export const ROLES = {
  'data-analyst': { label: 'Data Analyst', caps: ['data', 'research'] },
  researcher: { label: 'Researcher', caps: ['research'] },
  business: { label: 'Business Strategist', caps: ['strategy', 'finance'] },
  marketing: { label: 'Marketing', caps: ['marketing', 'content'] },
  developer: { label: 'Developer', caps: ['tech'] },
  designer: { label: 'UI/UX Designer', caps: ['design'] },
  finance: { label: 'Finance', caps: ['finance'] },
  pitch: { label: 'Pitch Lead', caps: ['pitch'] },
}

/** Which role best fills a missing capability (used by Team Gap). */
export const CAP_TO_ROLE = {
  data: 'data-analyst', research: 'researcher', strategy: 'business', marketing: 'marketing',
  tech: 'developer', design: 'designer', finance: 'finance', pitch: 'pitch', content: 'marketing', product: 'business',
}

export const GOALS = {
  learn: { label: 'Learn & gain experience', short: 'Learn' },
  prize: { label: 'Aim for a prize', short: 'Aim for a prize' },
  product: { label: 'Build a real product', short: 'Build a product' },
}

export const TIMES = {
  '2-5': { label: '2–5h', idx: 0 },
  '6-10': { label: '6–10h', idx: 1 },
  '10+': { label: '10h+', idx: 2 },
}

export const COMPETITIONS = {
  bic26: {
    id: 'bic26',
    name: 'Business Innovation Challenge 2026',
    short: 'BIC 2026',
    organizer: 'Fictional organiser · demo data',
    teamSize: [3, 4],
    registration: 'Registration open',
    deadline: '15 Jan 2027',
    prize: '120M VND prize pool',
    tagline: 'Pitch a business idea that solves a real problem for Vietnamese consumers.',
    focusCaps: ['strategy', 'marketing', 'research', 'data', 'finance', 'pitch', 'tech'],
    rounds: [
      { date: '15 Jan 2027', title: 'Team registration closes' },
      { date: '01 Feb 2027', title: 'Round 1 — written proposal' },
      { date: '01 Mar 2027', title: 'Round 2 — prototype & market validation' },
      { date: '20 Mar 2027', title: 'Final pitch day' },
    ],
  },
  uxs26: { id: 'uxs26', name: 'UX Design Sprint 2026', short: 'UXS 2026' },
}

const p = (id, name, initials, extra) => ({ id, name, initials, projects: [], competitions: [], eligible: true, ...extra })

/** Everyone in the demo world. `role/goal/time` = their own Hustly Match preferences. */
export const PEOPLE = {
  // --- Demo persona A: student looking for a team ---
  'u-linh': p('u-linh', 'Đặng Thùy Linh', 'TL', {
    school: 'NEU', major: 'Information Systems', year: '3rd year', location: 'Hà Nội', accent: 'sky',
    bio: 'I like turning messy survey data into decisions. Looking for my first serious competition.',
    skills: ['Python', 'SQL', 'SPSS', 'Survey design', 'Power BI'],
    projects: [{ title: 'Gen Z shopping behaviour in Hà Nội', kind: 'Class project', note: 'Survey of 214 students · SPSS analysis · Power BI dashboard' }],
    role: 'data-analyst', goal: 'prize', time: '6-10', cv: true,
  }),
  // --- Demo persona B: team leader (The Next Wave) ---
  'u-quan': p('u-quan', 'Trần Minh Quân', 'MQ', {
    school: 'NEU', major: 'Business Administration', year: '4th year', location: 'Hà Nội', accent: 'sun',
    bio: 'Started two student ventures. I care about shipping and pitching well.',
    skills: ['Business model canvas', 'Pitch decks', 'Financial modeling'],
    competitions: ['Startup Pitch Day 2025 — finalist'], cv: true,
  }),
  'u-hamy': p('u-hamy', 'Lê Hà My', 'HM', { school: 'NEU', major: 'Marketing', accent: 'blush', skills: ['Social media ads', 'Copywriting', 'Customer behavior analysis'] }),
  'u-ducanh': p('u-ducanh', 'Phạm Đức Anh', 'ĐA', { school: 'NEU', major: 'Finance', accent: 'lilac', skills: ['Public speaking', 'Excel modeling', 'Research'] }),

  // --- Candidates in BIC 2026 ---
  'u-minhanh': p('u-minhanh', 'Nguyễn Minh Anh', 'MA', {
    school: 'HUST', major: 'Data Science', year: '3rd year', location: 'Hà Nội', accent: 'sage',
    bio: 'Data person who wants to see models used by real businesses, not just in notebooks.',
    skills: ['Python', 'Machine learning', 'SPSS'],
    projects: [{ title: 'Churn prediction for a campus café chain', kind: 'Side project', note: 'Python · scikit-learn' }, { title: 'Survey analytics for student union', kind: 'Volunteer', note: 'SPSS · 600 responses' }],
    competitions: ['Data Hackathon 2025'], role: 'data-analyst', goal: 'prize', time: '6-10', cv: true,
    likesTeams: ['t-nextwave'], // simulated: already interested in this team
  }),
  'u-giabao': p('u-giabao', 'Võ Gia Bảo', 'GB', {
    school: 'HUST', major: 'Software Engineering', year: '2nd year', location: 'Hà Nội', accent: 'lilac',
    bio: 'Full-stack builder. Happiest when a prototype is live by Friday.',
    skills: ['React', 'Node.js', 'Python'], projects: [{ title: 'Campus lost & found web app', kind: 'Side project', note: 'React · Node.js · 1.2k users' }],
    competitions: ['Code Camp 2025'], role: 'developer', goal: 'product', time: '10+', cv: true,
  }),
  'u-phuongthao': p('u-phuongthao', 'Bùi Phương Thảo', 'PT', {
    school: 'UEH', major: 'Digital Design', year: '2nd year', location: 'TP. Hồ Chí Minh', accent: 'blush',
    bio: 'I interview users before I open Figma.', skills: ['Figma', 'User interviews', 'Prototyping'],
    projects: [{ title: 'Redesign of a bus-ticket app', kind: 'Class project', note: '8 user interviews · Figma prototype' }],
    role: 'designer', goal: 'learn', time: '2-5', cv: true,
  }),
  'u-hoangnam': p('u-hoangnam', 'Đỗ Hoàng Nam', 'HN', {
    school: 'FTU', major: 'Banking & Finance', year: '3rd year', location: 'Hà Nội', accent: 'sun',
    bio: 'Spreadsheets are my love language.', skills: ['Financial modeling', 'Excel modeling'],
    competitions: ['Finance Case 2025'], role: 'finance', goal: 'prize', time: '6-10', cv: true,
  }),
  'u-khanhvy': p('u-khanhvy', 'Hoàng Khánh Vy', 'KV', {
    school: 'NEU', major: 'Marketing', year: '2nd year', location: 'Hà Nội', accent: 'lilac',
    bio: 'Short-form video and brand voice.', skills: ['Copywriting', 'Video editing', 'Social media ads'],
    role: 'marketing', goal: 'learn', time: '6-10', cv: false,
  }),
  'u-tuankiet': p('u-tuankiet', 'Lý Tuấn Kiệt', 'TK', {
    school: 'NEU', major: 'Statistics', year: '1st year', location: 'Hà Nội', accent: 'sky',
    bio: '', skills: ['SQL', 'Power BI'], role: 'data-analyst', goal: null, time: null, cv: false,
  }),
  'u-thutrang': p('u-thutrang', 'Vũ Thu Trang', 'TT', { school: 'FTU', major: 'International Business', accent: 'sage', skills: ['Business model canvas', 'Pitch decks'], role: 'business', goal: 'prize', time: '6-10' }),
  'u-thanhhang': p('u-thanhhang', 'Ngô Thanh Hằng', 'TH', { school: 'FTU', major: 'Finance', accent: 'blush', skills: ['Financial modeling', 'Presentation'] }),
  'u-lanchi': p('u-lanchi', 'Đinh Lan Chi', 'LC', { school: 'NEU', major: 'Economics (alumna)', accent: 'sun', skills: ['Market research', 'SPSS'], role: 'researcher', goal: 'prize', time: '6-10', eligible: false }),
  // Members of other teams
  'u-b1': p('u-b1', 'Trịnh Hải Long', 'HL', { school: 'HUST', major: 'Computer Science', accent: 'lilac', skills: ['React', 'Node.js'] }),
  'u-b2': p('u-b2', 'Mai Quốc Huy', 'QH', { school: 'HUST', major: 'Computer Science', accent: 'sky', skills: ['Machine learning', 'Python'] }),
  'u-b3': p('u-b3', 'Phan Ngọc Hân', 'NH', { school: 'HUST', major: 'Information Technology', accent: 'sage', skills: ['React', 'Figma'] }),
  'u-m1': p('u-m1', 'Cao Bảo Ngọc', 'BN', { school: 'UEH', major: 'Marketing', accent: 'blush', skills: ['Copywriting', 'Video editing'] }),
  'u-m2': p('u-m2', 'Lâm Quốc Việt', 'QV', { school: 'UEH', major: 'Business', accent: 'sun', skills: ['Social media ads'] }),
  'u-o1': p('u-o1', 'Hà Thanh Tùng', 'TT', { school: 'HUST', major: 'Software Engineering', accent: 'sky', skills: ['Agile / Scrum', 'React'] }),
  'u-o2': p('u-o2', 'Tô Minh Châu', 'MC', { school: 'HUST', major: 'Product Design', accent: 'lilac', skills: ['Prototyping', 'Figma'] }),
  'u-l1': p('u-l1', 'Kiều Anh Thư', 'AT', { school: 'NEU', major: 'Business', accent: 'sage', skills: ['Business'] }),
  'u-l2': p('u-l2', 'Đoàn Gia Hưng', 'GH', { school: 'NEU', major: 'Marketing', accent: 'sun', skills: ['Marketing'] }),
  'u-l3': p('u-l3', 'Lưu Bảo Trâm', 'BT', { school: 'NEU', major: 'Communication', accent: 'blush', skills: ['Presentation'] }),
  'u-s1': p('u-s1', 'Quách Tuệ Nhi', 'TN', { school: 'UEH', major: 'Marketing', accent: 'lilac', skills: ['Social media ads', 'Copywriting'] }),
  'u-s2': p('u-s2', 'Huỳnh Đăng Khoa', 'ĐK', { school: 'UEH', major: 'Business', accent: 'sky', skills: ['Business model canvas'] }),
  'u-n1': p('u-n1', 'Tạ Hoài An', 'HA', { school: 'NEU', accent: 'sage', skills: ['Data analysis'] }),
  'u-n2': p('u-n2', 'Ông Văn Lộc', 'VL', { school: 'NEU', accent: 'sun', skills: ['Marketing'] }),
  'u-n3': p('u-n3', 'Lò Thị Hoa', 'TH', { school: 'NEU', accent: 'blush', skills: ['Finance'] }),
  'u-n4': p('u-n4', 'Vi Đức Mạnh', 'ĐM', { school: 'NEU', accent: 'lilac', skills: ['Pitch decks'] }),
  'u-pl1': p('u-pl1', 'Từ Khánh Duy', 'KD', { school: 'NEU', accent: 'sky', skills: ['Marketing'] }),
  'u-pp1': p('u-pp1', 'Châu Ngọc Diệp', 'ND', { school: 'UEH', accent: 'sky', skills: ['Figma'] }),
  'u-pp2': p('u-pp2', 'Mạc Thanh Bình', 'TB', { school: 'UEH', accent: 'sun', skills: ['Prototyping'] }),
}

/**
 * Teams. `lookingFor` = today's Hustlyspace "Looking for" tags. `needRole/goal/time/meeting`
 * = the leader's Hustly Match recruitment preferences (null = not set → shown as Unknown, BR11).
 */
/**
 * Optional Facebook link from the Hustlyspace profile (not a required field).
 * Handles are fictional demo placeholders, not real accounts. Profiles left out
 * of this list have no link, as many real profiles won't.
 */
const FACEBOOK = {
  'u-linh': 'hustlymatch.demo.thuylinh',
  'u-quan': 'hustlymatch.demo.minhquan',
  'u-thutrang': 'hustlymatch.demo.thutrang',
  'u-s1': 'hustlymatch.demo.tuenhi',
  'u-b1': 'hustlymatch.demo.hailong',
  'u-m1': 'hustlymatch.demo.baongoc',
  'u-minhanh': 'hustlymatch.demo.minhanh',
  'u-giabao': 'hustlymatch.demo.giabao',
  'u-phuongthao': 'hustlymatch.demo.phuongthao',
  'u-khanhvy': 'hustlymatch.demo.khanhvy',
}
for (const [id, handle] of Object.entries(FACEBOOK)) PEOPLE[id].facebook = `https://www.facebook.com/${handle}`
Object.assign(PEOPLE, GEN_PEOPLE)

export const TEAMS = {
  't-nextwave': {
    id: 't-nextwave', name: 'The Next Wave', initials: 'NW', competition: 'bic26', school: 'NEU', major: 'Business', accent: 'sun',
    leader: 'u-quan', members: ['u-quan', 'u-hamy', 'u-ducanh'], capacity: 4, recruiting: true,
    lookingFor: ['Data analysis', 'Technology'], needRole: 'data-analyst', goal: 'prize', time: '6-10', meeting: null,
    bio: 'Retail-tech idea: smarter restocking for neighbourhood convenience stores. Strong on business and marketing.',
    projects: ['Startup Pitch Day 2025 — finalist (as a team of 2)'],
  },
  't-phoenix': {
    id: 't-phoenix', name: 'Team Phoenix', initials: 'PX', competition: 'bic26', school: 'FTU', major: 'International Business', accent: 'blush',
    leader: 'u-thutrang', members: ['u-thutrang', 'u-thanhhang'], capacity: 4, recruiting: true,
    lookingFor: ['Market research', 'Data analysis'], needRole: 'researcher', goal: 'prize', time: '6-10', meeting: 'Tue & Sat evenings · online',
    bio: 'Export platform for Vietnamese craft brands. We need someone who can prove the market with real numbers.',
    projects: [], likesUsers: ['u-linh'], // simulated: this team already sent interest
  },
  't-byte': {
    id: 't-byte', name: 'Byte Brigade', initials: 'BB', competition: 'bic26', school: 'HUST', major: 'Computer Science', accent: 'lilac',
    leader: 'u-b1', members: ['u-b1', 'u-b2', 'u-b3'], capacity: 4, recruiting: true,
    lookingFor: ['Business', 'Marketing'], needRole: 'business', goal: 'product', time: '10+', meeting: 'Daily · in person',
    bio: 'AI receipt scanner for household budgeting. Built the tech, now need the business side.',
    projects: ['Code Camp 2025 — 2nd place'],
    fillsOnInterest: true, // demo: this slot gets taken just before you send interest (AD04)
  },
  't-mekong': {
    id: 't-mekong', name: 'Mekong Makers', initials: 'MM', competition: 'bic26', school: 'UEH', major: 'Marketing', accent: 'sage',
    leader: 'u-m1', members: ['u-m1', 'u-m2'], capacity: 3, recruiting: true,
    lookingFor: ['Design', 'Research'], needRole: 'designer', goal: 'learn', time: '2-5', meeting: 'Sunday mornings',
    bio: 'Storytelling-first brand for Mekong Delta fruit. Relaxed pace, first competition for all of us.',
    projects: [],
  },
  't-orbit': {
    id: 't-orbit', name: 'Orbit Studio', initials: 'OS', competition: 'bic26', school: 'HUST', major: 'Software Engineering', accent: 'sky',
    leader: 'u-o1', members: ['u-o1', 'u-o2'], capacity: 4, recruiting: true,
    lookingFor: ['Data analysis', 'Finance'], needRole: 'data-analyst', goal: 'product', time: '10+', meeting: 'Daily 15-min stand-up',
    bio: 'Building a subscription tool for small gyms — we want to keep it running after the competition.',
    projects: ['Live beta with 3 gyms'],
  },
  't-lotus': {
    id: 't-lotus', name: 'Lotus Labs', initials: 'LL', competition: 'bic26', school: 'NEU', major: 'Business', accent: 'blush',
    leader: 'u-l1', members: ['u-l1', 'u-l2', 'u-l3'], capacity: 4, recruiting: true,
    lookingFor: ['Research'], needRole: null, goal: 'learn', time: null, meeting: null,
    bio: 'Sustainable packaging idea for street-food vendors.',
    projects: [],
  },
  't-signal': {
    id: 't-signal', name: 'Saigon Signal', initials: 'SS', competition: 'bic26', school: 'UEH', major: 'Marketing', accent: 'lilac',
    leader: 'u-s1', members: ['u-s1', 'u-s2'], capacity: 4, recruiting: true,
    lookingFor: ['Data analysis', 'Marketing'], needRole: 'data-analyst', goal: 'prize', time: '10+', meeting: 'Thursday evenings',
    bio: 'Social-listening dashboard for F&B brands. Ambitious and fast-moving.',
    projects: [], likesUsers: ['u-linh'],
  },
  // --- Filtered out by hard rules (visible in the "Hard filter" step) ---
  't-northstar': {
    id: 't-northstar', name: 'Northstar', initials: 'NS', competition: 'bic26', school: 'NEU', accent: 'sun',
    leader: 'u-n1', members: ['u-n1', 'u-n2', 'u-n3', 'u-n4'], capacity: 4, recruiting: true,
    lookingFor: [], goal: 'prize', time: '6-10', meeting: null, bio: '', projects: [],
  },
  't-paper': {
    id: 't-paper', name: 'Paper Planes', initials: 'PP', competition: 'bic26', school: 'NEU', accent: 'sky',
    leader: 'u-pl1', members: ['u-pl1'], capacity: 4, recruiting: false,
    lookingFor: ['Marketing'], goal: 'learn', time: '2-5', meeting: null, bio: '', projects: [],
  },
  't-pixel': {
    id: 't-pixel', name: 'Pixel Pushers', initials: 'PP', competition: 'uxs26', school: 'UEH', accent: 'lilac',
    leader: 'u-pp1', members: ['u-pp1', 'u-pp2'], capacity: 3, recruiting: true,
    lookingFor: ['Research'], goal: 'learn', time: '2-5', meeting: null, bio: '', projects: [],
  },
}

Object.assign(TEAMS, GEN_TEAMS)

/** Candidate pool for BIC 2026 = everyone registered interest in the competition. */
export const BIC_POOL = ['u-linh', 'u-minhanh', 'u-giabao', 'u-phuongthao', 'u-hoangnam', 'u-khanhvy', 'u-tuankiet', 'u-thutrang', 'u-lanchi', 'u-hamy', 'u-ducanh', 'u-quan',
  ...GEN_POOL,
  // generated team members are registered too (they're excluded by BR02/BR04, as in real life)
  ...Object.values(GEN_TEAMS).filter((t) => t.competition === 'bic26').flatMap((t) => t.members)]

export const PERSONAS = {
  'u-linh': { id: 'u-linh', mode: 'team', label: 'Linh — student, no team yet', short: 'Linh', blurb: 'Data skills, first competition' },
  'u-quan': { id: 'u-quan', mode: 'members', label: 'Quân — leader of The Next Wave', short: 'Quân', blurb: 'Team 3/4, recruiting' },
}
