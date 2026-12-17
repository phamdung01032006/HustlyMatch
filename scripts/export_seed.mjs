// Export src/data/mock.js to backend/app/data/seed.json so the Python backend
// reads exactly the same fictional data as the frontend. mock.js stays the single source.
// Usage: node scripts/export_seed.mjs
import { writeFileSync, mkdirSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'

const root = join(dirname(fileURLToPath(import.meta.url)), '..')
const mock = await import(pathToFileURL(join(root, 'src/data/mock.js')).href)

const out = {
  CAPS: mock.CAPS,
  LITERAL_TAGS: mock.LITERAL_TAGS,
  SOFT_SKILLS: mock.SOFT_SKILLS,
  KEYWORDS: mock.KEYWORDS,
  ROLES: mock.ROLES,
  CAP_TO_ROLE: mock.CAP_TO_ROLE,
  GOALS: mock.GOALS,
  TIMES: mock.TIMES,
  COMPETITIONS: mock.COMPETITIONS,
  PEOPLE: mock.PEOPLE,
  TEAMS: mock.TEAMS,
  BIC_POOL: mock.BIC_POOL,
  PERSONAS: mock.PERSONAS,
}
const file = join(root, 'backend/app/data/seed.json')
mkdirSync(dirname(file), { recursive: true })
writeFileSync(file, JSON.stringify(out, null, 2) + '\n')
console.log(`wrote ${file}: ${Object.keys(out.PEOPLE).length} people, ${Object.keys(out.TEAMS).length} teams`)
