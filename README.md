# Hustly Match: prototype

This is a high-fidelity interactive prototype of AI-assisted team matching for Hustlyspace competitions (HACK@HUSTLY 2026).
All people, teams and results are fictional. AI behaviour is simulated in the browser, and the UI labels it as simulated.

## Run

```bash
npm install
npm run dev            # http://localhost:5173
npm run build          # static build → dist/
npm run build:single   # one self-contained HTML file → dist-single/index.html
```

## Demo path (about 3 minutes)

0. The app opens on **Sign in** (simulated: no real accounts). Pick a demo account (Linh or Quân), or **Sign up** to start as a brand-new student. You land on **Home**: your team, your matches, and a Find button.
1. **As Linh (student):** Find (Home, top nav or bottom tab) → "I'm looking for a team" → answer the 3 questions (try "Try an example", then Apply all) → watch the analysis → swipe or press buttons. Interested on *Team Phoenix* gives an instant mutual match → Start the conversation.
2. **Open Demo (bottom-right, or top-right on mobile) → switch to Quân (leader), or sign out and sign in as Quân:** Find → teammates → see the AI Team Gap → Discover → Interested on *Đặng Thùy Linh*.
3. **Switch back to Linh:** Interested on *The Next Wave* → mutual match → ask for an invitation. As Quân, send the invitation. As Linh, accept. The app rechecks capacity, then shows Joined.
4. **Demo → Simulate AI outage** to see the rule-based fallback. **Demo → Reset** to start over. **`#/kit`** shows the design system.

Use the sun/moon switch in the top nav to change the background between dark and white.

Keyboard on Discover: ← skip · → interested · S save · U undo · D details.

## Structure

```
src/
  data/mock.js          fictional competitions, people, teams (single source for the seed data)
  data/generated.js     100 generated candidates + 100 teams (output of scripts/gen_mock.mjs)
  engine/matching.js    hard filter → skills to capabilities → two-way score → explain → rank
  state/                store (reducer + localStorage), server mode (remote.js), match actions, hash router
  components/           UI kit (ui.jsx) and MatchCard
  screens/              Login, Signup, Home, Competition, Preferences, Analyzing, Discover, MyMatches, Connection, Kit, modals
  styles/               tokens.css (design tokens) and app.css
docs/HANDOFF.md         creative direction, design system, coverage checklist, assumptions, limitations
docs/MATCHING.md        proposed unsupervised matching algorithm for the backend (formulas, embeddings, evaluation)
docs/EMBEDDING_MODEL.md requirements, selection tests and comparison results for the sentence embedding model
docs/PROGRESS.md        backend progress log and API list
docs/DATA.md            demo data: hand-written scenario, generated people/teams, how to regenerate
docs/LOGIN.md           simulated sign in / sign up / Home as built (plan: docs/LOGIN_FLOW_PLAN.md)
scripts/eval_embedding.py runs the embedding model selection tests
scripts/build_skill_caps.py  offline: Qwen3 embeddings → backend/app/data/skill_caps.json
scripts/gen_mock.mjs     seeded generator → src/data/generated.js
scripts/export_seed.mjs  mock.js → backend/app/data/seed.json
scripts/dump_engine.mjs  JS engine results → fixture for the JS ↔ Python parity test
backend/                FastAPI + SQLite API (app/engine.py is the Python port of the engine)
```

## Backend

```
cd backend
python -m venv .venv
.venv/Scripts/pip install -r requirements-dev.txt      # macOS/Linux: .venv/bin/pip
.venv/Scripts/uvicorn app.main:app --reload --port 8000
.venv/Scripts/python -m pytest -q                       # engine, parity and API tests
```

Build the frontend against it with `VITE_API_URL=http://localhost:8000 npm run build` (or `npm run dev`).
Without `VITE_API_URL` the app runs entirely in the browser, which is what the GitHub Pages build does.
Live on Render: app https://hustly-match.onrender.com · API https://hustly-match-api.onrender.com/docs (free plan: the first visit after ~15 idle minutes takes up to a minute while the API wakes up).
Deploy everything (API + frontend in server mode) on Render with `render.yaml`: Dashboard → New → Blueprint.
After changing either engine, run `node scripts/dump_engine.mjs` and the tests again.
# HustlyMatch
