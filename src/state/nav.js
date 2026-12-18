// Pure navigation helpers for the simulated sign-in (docs/LOGIN_FLOW_PLAN.md §3.3).
// No React here, so they can be tested on their own.

const DEMO_PERSONAS = ['u-linh', 'u-quan']

/** Route only, without the "?query" part. */
export const routeOf = (full) => full.split('?')[0] || '/'
export const queryOf = (full) => new URLSearchParams(full.split('?')[1] || '')

/** Where a signed-in person lands first (plan §3.3, rows 2 and 3). Both demo personas take part in BIC 2026. */
export const landingFor = (state) => (DEMO_PERSONAS.includes(state.persona) ? '/home' : '/')

/** Pages that need a signed-in person. `/`, `/kit`, `/login` and `/signup` stay public. */
export const isGuarded = (route) => route === '/home' || route === '/match' || route.startsWith('/match/')

/** null when the page can be shown; otherwise the login route to go to, keeping the original path in ?next= */
export function guardRedirect(full, signedIn) {
  if (signedIn || !isGuarded(routeOf(full))) return null
  return `/login?next=${encodeURIComponent(full)}`
}

/** A safe in-app path from ?next=, or null. */
export function nextFrom(full) {
  const n = queryOf(full).get('next')
  if (!n || !n.startsWith('/') || n.startsWith('//')) return null
  const r = routeOf(n)
  return r === '/login' || r === '/signup' ? null : n
}

/** After signing in: the deep link if there is one, else the landing page. */
export const afterSignIn = (full, state) => nextFrom(full) || landingFor(state)

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']
// Whole days from today (local) to a "15 Jan 2027"-style date; null if it can't be read
export function daysUntil(dateText) {
  const [d, mon, y] = dateText.split(' ')
  const m = MONTHS.indexOf(mon)
  if (m < 0) return null
  const end = new Date(Number(y), m, Number(d))
  const now = new Date()
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate())
  return Math.round((end - today) / 86400000)
}

/** "just now", "5 min ago", "3 h ago", "2 d ago" */
export function ago(t, at = Date.now()) {
  const s = Math.max(0, Math.round((at - t) / 1000))
  if (s < 60) return 'just now'
  if (s < 3600) return `${Math.floor(s / 60)} min ago`
  if (s < 86400) return `${Math.floor(s / 3600)} h ago`
  return `${Math.floor(s / 86400)} d ago`
}
