# Hustly Match: design and prototype handoff

HACK@HUSTLY 2026 · AI-assisted two-sided team matching for Hustlyspace competitions.
Source of truth: `docs/Lập kế hoạch ghép đội AI.pdf`. `DESIGN.md` and the reference images were used for visual inspiration only.

---

## 1. Creative direction: "Ink & Slab"

**Idea.** Picture a competition noticeboard at night. The page is a dark ink board, which keeps Hustlyspace's existing dark mode (NFR05). Paper and colour slabs are pinned onto it, and each slab is one unit of meaning: a team, a reason, a score, a next step. The structure is neo-brutalist, the information is laid out bento-style, the labels and numerals have a retro-instrument feel, and stickers appear only at moments worth celebrating.

**Personality → decisions**

| Trait | How it shows up |
|---|---|
| Bold | Bricolage Grotesque 800 headlines, a large score numeral, 2px ink outlines, hard offset shadows |
| Smart | A "Why you match" slab sits on every card and shows its evidence (`SPSS · Survey design → Market research`). The score breakdown uses the PDF's weights |
| Playful | Stickers (star, burst, puzzle piece) appear on onboarding, the match moment and empty states. The match moment shows two puzzle-piece cards clicking together, not hearts |
| Connected | Both sides are visible. Students see what teams need, and leaders see the gap their team has |
| Human | Copy is plain and honest: "Unknown" instead of a low score, "Worth discussing" instead of "risk", and contact details stay private by default |

**Things we deliberately avoided**
- Dating-app patterns. There are no photos, no hearts, no "like" wording, no pressure counters and no streaks. The actions are "Skip · Save · Interested", and a match leads to a checklist, not a chat.
- AI clichés. There are no sparkle icons, no purple-blue gradients, no glassmorphism and no neon. The AI is shown as a console that lists its steps.
- Fake precision. An unknown criterion is excluded from the score and labelled as unknown (BR11). Team Gap shows Covered/Unknown/Missing, not a percentage.

## 2. Design system (summary)

Live reference: open the prototype at `#/kit`, or use Demo panel → Design system. Tokens are in `src/styles/tokens.css`; components are in `src/components/ui.jsx`.

- **Colour.** The ink scale runs from 950 (#121212) to 400. The paper scale runs from 100 (#f3eee4) to 600. **Ember #ff5b1f is the only action colour.** The sticker accents (lilac, sky, sage, sun, blush) are decorative and never carry state. Semantic states (success/warning/danger/info/unknown) always pair an icon with a text label. The context variables `--edge`, `--muted` and `--edge-contrast` let one component render correctly on both ink and paper.
- **Background theme.** A sun/moon switch in the top nav changes the ground between the dark ink board (default, matching Hustlyspace) and a warm peach-cream board (#fbeee6), with lighter paper cards so they stand off it. The choice is saved per browser (`hustly-match/theme`) and applied before first paint. Only the board tokens change (`--ground`, `--fg`, `--fg-muted`, `--line`, `--hover`, `--raised`). Paper cards keep their look, and ink panels (insights, action dock, analysis console, next step) stay dark in both themes. The match moment follows the theme: paper on the light board, ink on the dark, as slabs pinned to the board. On phones under 480px the switch shows one icon, and the "Competitions" link is hidden because the wordmark goes to the same page.
- **Type.** Bricolage Grotesque (display, 600–800), Be Vietnam Pro (UI, 400/500/600/700, with full Vietnamese support) and JetBrains Mono (labels and numerals, 500). They load from Google Fonts with only these weights; the browser fetches just the Latin / Vietnamese subsets a page uses and caches them. Without internet the UI falls back to system fonts.
- **Shape and depth.** Radii are 6/10/16/22/30 plus pill. Spacing uses a 4px scale. Hard offset shadows (`--sh-sm/md/lg`) appear **only** on things you can press or on the focal element.
- **Match card.** A bento spec card: an ink frame holding separate cells. The header has the name with an ember full stop. A tile in the profile's sticker colour, with the board's dot grid, carries the initials on a tilted paper badge. A tall score column has a hatched top, the score counting up and a % disc. Next come cells for why-you-match, needs and team skills, a row of three spec cells, and a footer.
- **Motion.** Cards, the analysis console and the match moment animate as before. Ambient motion adds slow-drifting confetti in the page margins, a ticker tape of real "most wanted" counts on the competition page, a wiggling puzzle sticker and spinning star, bars that grow in, a pulsing "new" dot, screens that rise in, and card cells and insight meters that arrive in sequence. The card's hatch slides slowly and the dots in its identity tile drift. Buttons lift on hover with a springy settle, and a band of diagonal stripes sweeps across them once. Their icons tilt or nudge, a press squashes the button into its shadow, and a click pops a ring outwards (the main actions also bounce). In the sidebar, a small puzzle piece docks into the brand mark every few seconds, and the active menu icon moves (the compass swings, the inbox bobs, the sliders shift). The match count pulses. A tips card rotates every 6 seconds; it pauses on hover and has a pause button, and starts paused under reduced motion. A striped progress bar shows profiles reviewed, and a live countdown runs to the registration deadline, calculated from today's date. Everything is decorative and stops under `prefers-reduced-motion`.
- **Components.** Button (primary/secondary/ink/danger/ghost, loading, disabled), IconButton, Chip (plain/covered/needed/unknown), Badge, Avatar/AvatarStack, Slots, segmented Meter (with an unknown state), ScoreTile (4 levels plus rule-based), CapChip, Segmented, ChoiceTile, Modal/Drawer (focus trap, Esc, focus restore), Toasts (with Undo), EmptyState, Stickers, and SimTag (marks anything simulated).

## 3. Screens and states delivered

| ID | Screen | Route / surface | States |
|---|---|---|---|
| — | Sign in / Sign up (simulated, no real accounts) | `#/login`, `#/signup` | demo account buttons (Linh, Quân), any email + password signs in as Linh, sign-up resets the demo and signs in as a fresh Linh, `?next=` deep links |
| — | Home | `#/home` | my team / matches / Find for Linh (no team), Quân (3/4) and a full team; bell lists recent match events; avatar menu and mobile "Me" sheet have Sign out |
| SCR01 | Competition detail + Hustly Match CTA | `#/` | first visit, returning ("Continue matching") |
| SCR02 | Matching mode | modal | find team / find members; blocked with a reason (no team, already in a team, team full) |
| SCR03 | Preferences | `#/match/preferences` | imported profile, validation error, "Skip for now", note parsing → "AI picked up" |
| SCR04 | AI Team Gap | inside SCR03 (leader) | covered/unknown/missing, "Your missing piece" |
| — | Analyzing | `#/match/analyzing` | 5-step console with real counts; rule-based fallback; skip animation |
| SCR05/06 | Discover teams / members | `#/match/discover` (+ `/list`) | cards and list views, swipe, buttons, keyboard, Undo, banners for AI-down and skipped prefs |
| SCR07 | Compatibility detail | drawer | breakdown, "What the AI read", leader gap diff, strengths, worth discussing, missing info, feedback |
| SCR08 | Full profile | modal | team or person |
| SCR09 | Mutual match success | modal | real two-sided match vs simulated reply (tagged) |
| SCR10 | My matches | `#/match/matches/:tab` | Matched / Pending / Saved; withdraw, remove, empty states |
| SCR11 | Connection / next step | `#/match/connect/:id` | conversation starter (tone, copy, regenerate), discussion checklist, contact consent, invitation request/send, recheck, joined, ended, expired |
| SCR12 | Empty / error | Discover | caught up, no results, team full, already joined, AI outage, team just filled (Byte Brigade) |
| SCR13 | Edit preferences | `#/match/preferences/edit` | update/cancel, re-ranks the queue |

Signed-out visitors can open `#/`, `#/kit`, `#/login` and `#/signup`; `#/home` and `#/match/*` redirect to `#/login?next=…`. The Find button is one shared action (`useStartFind`): the first time it asks what to find (SCR02) then Preferences, afterwards it goes straight to Discover. Bottom tabs on phones: Home · Find · Matches · Me.

Responsive layout is checked at 1440, 1280, 768 and 390. At ≤1099px the sidebar becomes a bottom tab bar. At ≤899px the insights panel collapses into the card. On mobile, the action dock stays above the tab bar. Phones (≤767px, with extra rules at ≤380px) get a compact layout so each screen fits one viewport: see `docs/PROGRESS.md` §4.

## 4. Requirements → screen coverage

**Functional**

| Req | Where | Status |
|---|---|---|
| FR01 Access Hustly Match | SCR01 CTA, top nav "Find teammates" | ✅ |
| FR02 Choose mode | SCR02 with role rules (BR05) | ✅ |
| FR03 Set needs | SCR03 role / goal / time / meeting + free-text note | ✅ |
| FR04 Filter profiles | Engine hard filter; counts shown in the Analyzing console | ✅ |
| FR05 AI matching | Engine: normalise → weighted score → rank | ✅ simulated (see §5) |
| FR06 Matching card | SCR05/06 card | ✅ |
| FR07 Swipe interaction | Drag, buttons and keys ← → S U D; no gesture-only actions (NFR03) | ✅ |
| FR08 AI explanation | Card "Why you match" + SCR07 | ✅ |
| FR09 Mutual match | Store: a match only when both sides are interested (BR06) | ✅ |
| FR10 Match notification | SCR09 modal, nav badge, toasts | ✅ in-app only |
| FR11 Match list | SCR10 | ✅ |
| FR12 View full profile | SCR08 | ✅ |
| FR13 AI icebreaker | SCR11 conversation starter | ✅ template-based, labelled |
| FR14 Feedback | SCR07 "Was this useful?" + reasons | ✅ stored locally |
| FR15 Undo swipe | Dock Undo, toast Undo, `U` key | ✅ |
| FR16 Team health analysis | SCR04 Team Gap + SCR07 "Your team, with X" | ✅ |

**Business rules**: BR01 only the selected competition ✅ · BR02 full teams excluded ✅ · BR03 ineligible profiles excluded ✅ · BR04 self and own members excluded ✅ · BR05 only a leader can recruit ✅ · BR06 mutual interest only ✅ · BR07 a match ≠ joining (the Connection stepper and copy say so) ✅ · BR08 capacity recheck before joining (Accept → Recheck) ✅ · BR09 no gender or appearance data exists in the model; avatars are initials ✅ · BR10 explanations only cite skills found in the profile, and inferred links are tagged "semantic" ✅ · BR11 unknowns are flagged and excluded from the score ✅

**Non-functional**: NFR01 cards render instantly (local data) ✅ · NFR02 analysis runs ~3s with a step console, and can be skipped ✅ · NFR03 swipe or buttons or keyboard ✅ · NFR04 desktop + mobile ✅ · NFR05 Hustlyspace dark nav and wordmark ✅ · NFR06 fictional data only; contact sharing is opt-in ✅ · NFR07 every recommendation shows its reasons ✅ · NFR08 Demo → "Simulate AI outage" switches to keyword rules, with a banner and a "Rule-based" score tile ✅

**Activity flows**: AD01 student journey ✅ · AD02 leader journey ✅ · AD03 AI processing pipeline (visible in the Analyzing console) ✅ · AD04 mutual match, including "team filled meanwhile" ✅ · AD05 join confirmation with recheck, other matches expiring and recruiting closing ✅

**Accessibility**: AA contrast pairs (ink on paper, paper on ink, ink on ember), visible 3px focus ring, focus-trapped modals and drawers, labelled icon buttons, text plus icon for every state, reduced motion.

## 5. What is real vs simulated

| Part | Status in prototype |
|---|---|
| Hard filter, weighted scoring (40/20/20/15/5), unknown handling, ranking | **Real logic** running in the browser (`src/engine/matching.js`) on fictional data |
| Semantic skill understanding (e.g. "SPSS" → Data analysis) | **Simulated.** A hand-built skill graph stands in for an LLM or embeddings. Marked "semantic" in the UI |
| Free-text note extraction (EN + VI) | **Simulated** with regex rules. Labelled "AI picked up" plus a simulated tag |
| Conversation starter | **Template-based**, labelled "Template-based, not an LLM" |
| Other side's interest / replies | **Simulated.** Some fictional teams already "like" Linh. Linh ↔ Quân is a real two-sided flow, and you switch personas to play both sides |
| AI outage | **Simulated** with a demo toggle |
| Auth, database, notifications, chat | **Not built.** State lives in `localStorage` (`hustly-match/v1`). The demo panel has a Reset button |

None of this is production-ready. Scores are fit estimates from the profile and preferences, not predictions of success, and the UI says so.

## 5b. Facebook contact (optional profile field)

- Hustlyspace profiles may have a Facebook link. It is optional, so some demo profiles have none.
- Before a match, the full profile only says whether a link exists. It is never shown. While a match is active, the full profile shows the same open/copy Facebook button once the other side has shared, or says they haven't shared it yet.
- After a mutual match, the connection page has a **Connect on Facebook** card. For a team, the contact is its leader. Each side's link becomes visible to the other side only after that side turns on **Share my Facebook** (off by default, and can be turned off again). If the other side has no link, the card says so. If you have none, it explains how to add one in Hustlyspace.
- In **My matches**, a matched row shows a **Facebook** button once the other side has shared its link, or a "Facebook not shared yet" note if they have a link they haven't shared. Rows where the other side has no link show neither.
- Between the two demo personas (Linh and Quân), consent is real: Linh's switch controls what Quân sees. With fictional profiles, the other side's sharing is simulated and labelled.
- All Facebook links are fictional placeholders (`facebook.com/hustlymatch.demo.*`). They are not real accounts.

## 6. Key assumptions

1. The UI is in English, following the PDF wireframes. Names and the example note are Vietnamese, and the fonts support Vietnamese fully.
2. One competition is in scope: "Business Innovation Challenge 2026" (fictional). Other competitions exist in the data only so the filter can show it excludes them.
3. Two demo personas replace login: **Linh** (student looking for a team) and **Quân** (leader of The Next Wave, 3/4 members).
4. "Interested" is private until it's mutual. A skip is never shown to the other side.
5. Matching opens a structured "talk first" step (checklist + starter) instead of in-app chat, which is out of scope per the PDF.
6. Joining requires the leader's invitation and the candidate's acceptance, then a capacity recheck (BR08).

## 7. Known limitations

- No real AI, backend or multi-user sync. The two sides of a match share one browser's storage.
- The skill graph and parser cover only the demo vocabulary. Unusual skills fall back to keyword matching.
- Notifications are in-app only (badge and toast). There is no email or push.
- Feedback (FR14) is stored but does not retrain anything.
- The Overview/Timeline/Rules tabs on the competition page are lightweight placeholders for the existing Hustlyspace page.
- Visual QA was done in Chromium-based Edge only. Safari and Firefox were not tested.
