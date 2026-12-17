// Server mode. When VITE_API_URL is set at build time, the backend (backend/app) owns the
// matching state: the browser still applies each action locally for instant feedback, sends
// it to the API, and then takes the server's state as the truth.
// Without VITE_API_URL the app runs fully in the browser (localStorage), as before.

const RAW_API = import.meta.env?.VITE_API_URL || globalThis.HUSTLY_API_URL || ''
// Render passes a bare host name ("x.onrender.com"); add the scheme.
export const API_URL = (RAW_API && !/^https?:\/\//.test(RAW_API) ? `https://${RAW_API}` : RAW_API).replace(/\/$/, '')
export const REMOTE = !!API_URL

const SESSION_KEY = 'hustly-match/session'
function sessionId() {
  let id = localStorage.getItem(SESSION_KEY)
  if (!id) {
    id = (crypto.randomUUID?.() || `${Date.now()}-${Math.random().toString(36).slice(2)}`).replace(/[^A-Za-z0-9_-]/g, '')
    localStorage.setItem(SESSION_KEY, id)
  }
  return id
}

export class ApiError extends Error {
  constructor(status, body) {
    super(body?.message || (typeof body?.detail === 'string' ? body.detail : `Request failed (${status})`))
    this.status = status
    this.code = body?.error
  }
}

export async function request(path, { method = 'GET', body, persona } = {}) {
  let res
  try {
    res = await fetch(`${API_URL}${path}`, {
      method,
      headers: { 'Content-Type': 'application/json', 'X-Demo-Session': sessionId(), 'X-User-Id': persona || 'u-linh' },
      body: body === undefined ? undefined : JSON.stringify(body),
    })
  } catch {
    throw new ApiError(0, { message: 'Cannot reach the matching server' })
  }
  const data = await res.json().catch(() => null)
  if (!res.ok) throw new ApiError(res.status, data)
  return data
}

/** Reducer action → API call. null = the action is UI-only (persona, queue, view …). */
export function requestFor(a, persona) {
  const enc = encodeURIComponent
  switch (a.type) {
    case 'prefs': return ['/api/me/preferences', { method: 'PUT', body: { prefs: a.prefs, skipped: !!a.skipped } }]
    case 'decide': return a.decision === 'skipped' ? ['/api/decisions', { method: 'POST', body: { profileId: a.id, decision: 'skipped' } }] : null
    case 'undo': return ['/api/decisions/undo', { method: 'POST' }]
    case 'save': return [`/api/saved/${enc(a.id)}`, { method: 'POST' }]
    case 'withdraw': return [`/api/decisions/${enc(a.id)}/withdraw`, { method: 'POST' }]
    case 'matchStatus': return [`/api/matches/${enc(a.id)}`, { method: 'PATCH', body: { status: a.status, log: a.log || null } }]
    case 'matchPatch': {
      const body = {}
      for (const k of ['checklist', 'share', 'requested']) if (k in a.patch) body[k] = a.patch[k]
      return [`/api/matches/${enc(a.id)}`, { method: 'PATCH', body }]
    }
    case 'join': return [`/api/matches/${enc(a.id)}/join`, { method: 'POST' }]
    case 'feedback': return [`/api/feedback/${enc(a.id)}`, { method: 'PUT', body: { value: a.value } }]
    case 'aiDown': return ['/api/demo/ai-outage', { method: 'PUT', body: { value: !!a.value } }]
    case 'reset': return ['/api/demo/reset', { method: 'POST' }]
    default: return null
  }
}
