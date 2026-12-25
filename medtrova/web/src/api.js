// Data access + session. Talks to the FastAPI backend when it's up;
// falls back to static JSON snapshots (baked by api/export_demo.py) so
// the app also works on GitHub Pages. In static mode, logins are checked
// against the demo roster and write actions are disabled.

const FORCE_DEMO = import.meta.env.VITE_DEMO === '1'
// Where the API lives. Empty means the same origin as the page.
const API_URL = (import.meta.env.VITE_API_URL || '').replace(/\/$/, '')
export const PUBLIC_DEMO = import.meta.env.VITE_PUBLIC_DEMO === '1'
let demoMode = FORCE_DEMO

export function isDemo() {
  return demoMode
}

// A random id for this browser. The shared demo uses it to show each visitor
// only the prescriptions they created. It says nothing about the person.
function visitorId() {
  try {
    let id = localStorage.getItem('vv-visitor')
    if (!id) {
      id = Array.from(crypto.getRandomValues(new Uint8Array(16)), (b) => b.toString(16).padStart(2, '0')).join('')
      localStorage.setItem('vv-visitor', id)
    }
    return id
  } catch { return null }
}

function requestHeaders(extra = {}) {
  const token = getSession()?.token
  const visitor = PUBLIC_DEMO ? visitorId() : null
  return {
    ...extra,
    ...(token ? { Authorization: `Bearer ${token}` } : {}),
    ...(visitor ? { 'X-Demo-Visitor': visitor } : {}),
  }
}

// ---------------- session ----------------

export function getSession() {
  try { return JSON.parse(localStorage.getItem('vv-auth')) } catch { return null }
}

export function setSession(s) {
  if (s) localStorage.setItem('vv-auth', JSON.stringify(s))
  else localStorage.removeItem('vv-auth')
}

// Demo roster mirrors etl/seed_ops.py — password demo123 for everyone.
export const DEMO_USERS = [
  { username: 'arjun.mehta', name: 'Arjun Mehta', role: 'admin', portal: 'employee',
    designation: 'COO', tenant_name: 'Reliable Diagnostics India', permissions: ['*'] },
  { username: 'priya.iyer', name: 'Priya Iyer', role: 'leadership', portal: 'employee',
    designation: 'VP Service Operations', tenant_name: 'Reliable Diagnostics India', permissions: ['*.view'] },
  { username: 'rahul.khanna', name: 'Rahul Khanna', role: 'operations', portal: 'employee',
    designation: 'Regional Operations Manager', tenant_name: 'Reliable Diagnostics India',
    permissions: ['dashboard.view','clients.view','vendors.view','sales.view','sales.manage','assets.view','assets.manage','installations.view','installations.manage','contracts.view','maintenance.view','maintenance.manage','service.view','service.manage','inventory.view','inventory.manage','procurement.view','reports.view','insights.view','notifications.view','users.view','data.view'] },
  { username: 'sneha.rao', name: 'Sneha Rao', role: 'finance', portal: 'employee',
    designation: 'Finance Controller', tenant_name: 'Reliable Diagnostics India',
    permissions: ['dashboard.view','clients.view','sales.view','contracts.view','finance.view','finance.manage','reports.view','insights.view','notifications.view','data.view'] },
  { username: 'vikram.das', name: 'Vikram Das', role: 'technician', portal: 'employee',
    designation: 'Senior Service Engineer', tenant_name: 'Reliable Diagnostics India',
    permissions: ['dashboard.view','assets.view','maintenance.view','maintenance.manage','service.view','service.manage','inventory.view','notifications.view'] },
  { username: 'dr.ananya.sharma', name: 'Dr. Ananya Sharma', role: 'doctor', portal: 'employee',
    designation: 'Consultant Physician', tenant_name: 'Medtrova Care Hospital',
    permissions: ['prescriptions.view','prescriptions.create'] },
  { username: 'reception.riya', name: 'Riya Verma', role: 'receptionist', portal: 'employee',
    designation: 'Reception Executive', tenant_name: 'Medtrova Care Hospital',
    permissions: ['prescriptions.view','prescriptions.print'] },
  { username: 'hospital.portal', name: 'Dr. Neha Kapoor', role: 'client_admin', portal: 'client',
    designation: 'Lab Director', tenant_name: 'Pinkstone Diagnostics',
    permissions: ['dashboard.view','sales.view','finance.view','assets.view','installations.view','contracts.view','maintenance.view','service.view','service.manage','feedback.submit','notifications.view','insights.view','reports.view'] },
  { username: 'reliable.partner', name: 'Sameer Bhat', role: 'vendor_admin', portal: 'vendor',
    designation: 'OEM Partner Manager', tenant_name: 'Reliable MedTech',
    permissions: ['dashboard.view','vendors.view','sales.view','assets.view','procurement.view','notifications.view','reports.view','insights.view'] },
  { username: 'platform.owner', name: 'Ishita Rao', role: 'super_admin', portal: 'super_admin',
    designation: 'Platform Owner', tenant_name: 'Medtrova Cloud', permissions: ['*'] },
]

export async function loginRequest(username, password) {
  if (!demoMode) {
    try {
      const r = await fetch(`${API_URL}/api/ops/auth/login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ username, password }),
      })
      if (r.ok) return await r.json()
      if (r.status === 401 || r.status === 403) {
        throw Object.assign(new Error((await r.json()).detail), { auth: true })
      }
      throw new Error(`api ${r.status}`)
    } catch (e) {
      if (e.auth) throw e
      demoMode = true // backend down -> static demo login below
    }
  }
  const u = DEMO_USERS.find((x) => x.username === username.trim().toLowerCase())
  if (!u || password !== 'demo123') {
    throw Object.assign(new Error('invalid username or password'), { auth: true })
  }
  return { token: 'demo', user: u }
}

// ---------------- reads ----------------

export function demoSlug(path, params = {}) {
  const parts = [path.replace(/\//g, '_')]
  Object.keys(params).sort().forEach((key) => {
    if (params[key] !== undefined && params[key] !== '') parts.push(String(params[key]).replace(/\W+/g, '-'))
  })
  return parts.join('_')
}

export async function apiGet(path, params = {}) {
  if (!demoMode) {
    try {
      const qs = new URLSearchParams(params).toString()
      const r = await fetch(`${API_URL}/api/${path}${qs ? `?${qs}` : ''}`, { headers: requestHeaders() })
      if (r.ok) return await r.json()
      if (r.status === 401) {
        setSession(null)
        window.location.hash = '#/'
        throw Object.assign(new Error('session expired'), { scoped: true })
      }
      if (r.status === 403 || r.status === 400) {
        throw Object.assign(new Error((await r.json()).detail), { scoped: true })
      }
      throw new Error(`api ${r.status}`)
    } catch (e) {
      if (e.scoped) throw e
      demoMode = true
    }
  }
  const r = await fetch(`${import.meta.env.BASE_URL}demo/${demoSlug(path, params)}.json`)
  if (!r.ok) throw new Error(`no snapshot for ${demoSlug(path, params)}`)
  return await r.json()
}

// ---------------- writes ----------------

export async function apiSend(method, path, body) {
  if (demoMode) {
    throw Object.assign(new Error('Static demo — write actions need the live backend.'), { demo: true })
  }
  const headers = requestHeaders({ 'Content-Type': 'application/json' })
  const r = await fetch(`${API_URL}/api/${path}`, { method, headers, body: body ? JSON.stringify(body) : undefined })
  const data = await r.json().catch(() => ({}))
  if (!r.ok) throw new Error(typeof data.detail === 'string' ? data.detail : r.status === 422 ? 'Please check the values you entered.' : `api ${r.status}`)
  return data
}

export const apiPost = (path, body) => apiSend('POST', path, body)
export const apiPatch = (path, body) => apiSend('PATCH', path, body)

// ---------------- role model ----------------

// What each login role can open in the app (mirrors API enforcement).
export const ACCESS = {
  admin:      ['overview', 'clients', 'fleet', 'service', 'orders', 'inventory', 'team', 'bi', 'quality', 'dictionary'],
  leadership: ['overview', 'clients', 'fleet', 'service', 'orders', 'bi', 'quality', 'dictionary'],
  operations: ['overview', 'clients', 'fleet', 'service', 'orders', 'inventory', 'bi', 'quality', 'dictionary'],
  finance:    ['overview', 'clients', 'orders', 'bi', 'dictionary'],
  technician: ['overview', 'fleet', 'service', 'inventory', 'dictionary'],
}

// Login role -> clinical-BI role (the hospital-side dashboards).
export const BI_ROLE = {
  admin: 'leadership', leadership: 'leadership',
  operations: 'operations', finance: 'finance', technician: null,
}

export function hasPermission(user, permission) {
  const permissions = user?.permissions || []
  if (permissions.includes('*')) return true
  if (permissions.includes(permission)) return true
  if (permissions.includes('*.view') && permission.endsWith('.view')) return true
  return false
}

// Kept for V1 pages; the enterprise shell uses hasPermission(user, permission).
export const can = (role, page) => (ACCESS[role] || []).includes(page)

// ---------------- formatting ----------------

export function fmtMonth(ym) {
  const names = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']
  if (typeof ym === 'string') {                    // '2026-03'
    const [y, m] = ym.split('-')
    return `${names[+m - 1]} ’${y.slice(2)}`
  }
  return `${names[(ym % 100) - 1]} ’${String(Math.floor(ym / 100) % 100).padStart(2, '0')}`
}

export function fmtDay(dateKey) {
  const names = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']
  return `${names[Math.floor(dateKey / 100) % 100 - 1]} ${dateKey % 100}`
}

export function fmtMoney(n) {
  if (n == null) return '—'
  if (n >= 1e6) return `$${(n / 1e6).toFixed(2)}M`
  if (n >= 1e3) return `$${(n / 1e3).toFixed(1)}k`
  return `$${Math.round(n)}`
}

// Indian business amounts: lakh / crore.
export function fmtINR(n) {
  if (n == null) return '—'
  const abs = Math.abs(n)
  if (abs >= 1e7) return `₹${(n / 1e7).toFixed(2)} Cr`
  if (abs >= 1e5) return `₹${(n / 1e5).toFixed(1)} L`
  if (abs >= 1e3) return `₹${(n / 1e3).toFixed(0)}k`
  return `₹${Math.round(n)}`
}

export function fmtDate(iso) {
  if (!iso) return '—'
  const d = new Date(iso)
  return d.toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: '2-digit' })
}

// ---------------- table export ----------------

// Client-side CSV export of whatever the user currently sees (post-filter,
// post-scope) — the download can never contain rows the API didn't serve.
export function exportCSV(rows, filename) {
  if (!rows?.length) return
  const cols = Object.keys(rows[0])
  const escape = (v) => {
    const s = v == null ? '' : String(v)
    return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s
  }
  const csv = [cols.join(','), ...rows.map((r) => cols.map((c) => escape(r[c])).join(','))].join('\n')
  const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }))
  const a = document.createElement('a')
  a.href = url
  a.download = `${filename}-${new Date().toISOString().slice(0, 10)}.csv`
  a.click()
  URL.revokeObjectURL(url)
}
