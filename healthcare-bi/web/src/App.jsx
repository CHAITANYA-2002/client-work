import { useEffect, useMemo, useState } from 'react'
import { NavLink, Navigate, Route, Routes, useLocation, useNavigate } from 'react-router-dom'
import { apiGet, apiPatch, BI_ROLE, getSession, hasPermission, isDemo, setSession } from './api.js'
import Icon, { ProductMark } from './components/Icons.jsx'
import Login from './pages/Login.jsx'
import OpsOverview from './pages/OpsOverview.jsx'
import Clients from './pages/Clients.jsx'
import Fleet from './pages/Fleet.jsx'
import Service from './pages/Service.jsx'
import Orders from './pages/Orders.jsx'
import Inventory from './pages/Inventory.jsx'
import Team from './pages/Team.jsx'
import Dashboard from './pages/Dashboard.jsx'
import DataQuality from './pages/DataQuality.jsx'
import Dictionary from './pages/Dictionary.jsx'
import ModuleWorkspace from './pages/ModuleWorkspace.jsx'
import PrescriptionWorkspace from './pages/PrescriptionWorkspace.jsx'

const NAV_GROUPS = [
  { label: 'Command center', items: [
    { id: 'overview', to: '/overview', label: 'Overview', icon: 'grid', permission: 'dashboard.view' },
  ] },
  { label: 'Commercial', items: [
    { id: 'crm', to: '/crm', label: 'CRM & pipeline', icon: 'crm', permission: 'crm.view' },
    { id: 'clients', to: '/clients', label: 'Client accounts', icon: 'clients', permission: 'clients.view' },
    { id: 'vendors', to: '/vendors', label: 'Vendors & OEMs', icon: 'vendors', permission: 'vendors.view' },
    { id: 'sales', to: '/sales', label: 'Quotes & orders', icon: 'sales', permission: 'sales.view' },
  ] },
  { label: 'Equipment service', items: [
    { id: 'assets', to: '/fleet', label: 'Machine lifecycle', icon: 'assets', permission: 'assets.view' },
    { id: 'installations', to: '/installations', label: 'Installations', icon: 'install', permission: 'installations.view' },
    { id: 'contracts', to: '/contracts', label: 'Warranty & AMC', icon: 'contract', permission: 'contracts.view' },
    { id: 'maintenance', to: '/maintenance', label: 'Preventive maintenance', icon: 'maintenance', permission: 'maintenance.view' },
    { id: 'service', to: '/service', label: 'Breakdown service', icon: 'service', permission: 'service.view' },
  ] },
  { label: 'Clinical care', items: [
    { id: 'prescriptions', to: '/prescriptions', label: 'Prescriptions', icon: 'prescription', permission: 'prescriptions.view', roles: ['doctor', 'receptionist'] },
  ] },
  { label: 'Supply & finance', items: [
    { id: 'inventory', to: '/inventory', label: 'Inventory', icon: 'inventory', permission: 'inventory.view' },
    { id: 'procurement', to: '/procurement', label: 'Procurement', icon: 'procurement', permission: 'procurement.view' },
    { id: 'finance', to: '/finance', label: 'Finance & billing', icon: 'finance', permission: 'finance.view' },
  ] },
  { label: 'Intelligence', items: [
    { id: 'feedback', to: '/feedback', label: 'Customer feedback', icon: 'feedback', permissions: ['feedback.view', 'feedback.submit'] },
    { id: 'reports', to: '/reports', label: 'Reports & BI', icon: 'reports', permission: 'reports.view' },
    { id: 'insights', to: '/insights', label: 'AI insights', icon: 'insights', permission: 'insights.view', badge: 'insights' },
  ] },
  { label: 'Administration', items: [
    { id: 'team', to: '/team', label: 'People & access', icon: 'team', permission: 'users.view' },
    { id: 'audit', to: '/audit', label: 'Audit & activity', icon: 'audit', permission: 'audit.view' },
    { id: 'data', to: '/data', label: 'Data governance', icon: 'data', permission: 'data.view' },
  ] },
]

const PORTAL_LABELS = {
  employee: 'Employee portal', client: 'Hospital client portal',
  vendor: 'OEM partner portal', super_admin: 'Super admin console',
}

function allowed(user, item) {
  if (item.roles && !item.roles.includes(user.role)) return false
  if (item.permissions) return item.permissions.some((p) => hasPermission(user, p))
  return hasPermission(user, item.permission)
}

function Guard({ user, permission, permissions, roles, children }) {
  const roleAllowed = !roles || roles.includes(user.role)
  const ok = roleAllowed && (permissions ? permissions.some((p) => hasPermission(user, p)) : hasPermission(user, permission))
  return ok ? children : <Navigate to="/overview" replace />
}

function portalLabel(user) {
  if (user.role === 'doctor') return 'Doctor portal'
  if (user.role === 'receptionist') return 'Reception portal'
  return PORTAL_LABELS[user.portal] || 'Employee portal'
}

function portalMark(user) {
  if (user.role === 'doctor') return 'DR'
  if (user.role === 'receptionist') return 'RX'
  return user.portal === 'client' ? 'HC' : user.portal === 'vendor' ? 'RM' : user.portal === 'super_admin' ? 'VV' : 'RD'
}

function workspaceName(user) {
  if (['doctor', 'receptionist'].includes(user.role)) return 'Medtrova Care Hospital'
  return user.tenant_name || 'Reliable Diagnostics'
}

function CommandPalette({ open, onClose, navItems }) {
  const [query, setQuery] = useState('')
  const [remote, setRemote] = useState([])
  const navigate = useNavigate()
  useEffect(() => {
    if (!open) { setQuery(''); setRemote([]); return }
    const id = setTimeout(() => {
      if (query.trim().length > 1) apiGet('ops/search', { q: query.trim() }).then((d) => setRemote(d.results)).catch(() => setRemote([]))
    }, 180)
    return () => clearTimeout(id)
  }, [query, open])
  if (!open) return null
  const local = navItems.filter((item) => item.label.toLowerCase().includes(query.toLowerCase()))
  const go = (to) => { navigate(to); onClose() }
  return (
    <div className="overlay" onMouseDown={onClose}>
      <div className="command-palette" onMouseDown={(e) => e.stopPropagation()}>
        <div className="command-input"><Icon name="search" /><input autoFocus value={query}
          onChange={(e) => setQuery(e.target.value)} placeholder="Search clients, serial numbers, tickets, or modules…" /><kbd>ESC</kbd></div>
        <div className="command-results">
          <div className="command-label">Navigate</div>
          {local.slice(0, 7).map((item) => <button key={item.id} onClick={() => go(item.to)}>
            <span className="command-icon"><Icon name={item.icon} /></span><span>{item.label}</span><Icon name="arrow" size={14} />
          </button>)}
          {remote.length > 0 && <div className="command-label">Records</div>}
          {remote.map((item) => <button key={`${item.type}-${item.id}`} onClick={() => go(item.route)}>
            <span className="record-type">{item.type.slice(0, 2).toUpperCase()}</span><span><b>{item.title}</b><small>{item.meta}</small></span><Icon name="arrow" size={14} />
          </button>)}
          {query && !local.length && !remote.length && <div className="command-empty">No matching module or record.</div>}
        </div>
        <div className="command-footer"><span><kbd>↵</kbd> open</span><span><kbd>↑↓</kbd> navigate</span><span>Search respects your permissions and portal scope.</span></div>
      </div>
    </div>
  )
}

function NotificationPanel({ open, data, onClose, onRead }) {
  if (!open) return null
  const items = data?.notifications || []
  return (
    <div className="popover notification-panel">
      <div className="popover-head"><div><b>Notifications</b><span>{items.filter((x) => !x.read_on).length} unread</span></div><button onClick={onClose}><Icon name="close" /></button></div>
      <div className="notification-list">
        {items.map((item) => <button key={item.notification_id} className={item.read_on ? 'read' : ''} onClick={() => onRead(item)}>
          <i className={`severity-dot ${item.severity}`} /><span><b>{item.title}</b><small>{item.body}</small><time>{new Date(item.created_on).toLocaleString('en-IN', { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' })}</time></span>
        </button>)}
        {!items.length && <div className="command-empty">You’re all caught up.</div>}
      </div>
      <div className="popover-foot">Delivery channels: in-app · email · SMS · WhatsApp</div>
    </div>
  )
}

export default function App() {
  const [session, setSessionState] = useState(getSession())
  const [collapsed, setCollapsed] = useState(false)
  const [mobileOpen, setMobileOpen] = useState(false)
  const [palette, setPalette] = useState(false)
  const [notificationOpen, setNotificationOpen] = useState(false)
  const [platform, setPlatform] = useState(null)
  const [theme, setTheme] = useState(() => localStorage.getItem('vv-theme') || 'dark')
  const [workspace, setWorkspace] = useState(() => localStorage.getItem('vv-workspace') || 'all')
  const location = useLocation()
  const navigate = useNavigate()

  const user = session?.user
  const navGroups = useMemo(() => !user ? [] : NAV_GROUPS.map((group) => ({ ...group, items: group.items.filter((item) => allowed(user, item)) })).filter((g) => g.items.length), [user])
  const navItems = navGroups.flatMap((g) => g.items)
  const active = navItems.find((item) => location.pathname.startsWith(item.to)) || navItems[0]

  useEffect(() => {
    document.documentElement.dataset.theme = theme
    localStorage.setItem('vv-theme', theme)
  }, [theme])
  useEffect(() => {
    if (!user) return
    apiGet('ops/platform', { portal: user.portal || 'employee' }).then(setPlatform).catch(() => setPlatform(null))
  }, [user])
  useEffect(() => {
    const handle = (e) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') { e.preventDefault(); setPalette(true) }
      if (e.key === 'Escape') { setPalette(false); setNotificationOpen(false) }
    }
    window.addEventListener('keydown', handle)
    return () => window.removeEventListener('keydown', handle)
  }, [])
  useEffect(() => { setMobileOpen(false) }, [location.pathname])

  const handleLogin = (next) => { setSession(next); setSessionState(next); navigate(['doctor', 'receptionist'].includes(next.user.role) ? '/prescriptions' : '/overview') }
  const logout = () => { setSession(null); setSessionState(null); navigate('/') }
  const markRead = (item) => {
    setPlatform((current) => ({ ...current, notifications: current.notifications.map((n) => n.notification_id === item.notification_id ? { ...n, read_on: new Date().toISOString() } : n) }))
    apiPatch(`ops/notifications/${item.notification_id}/read`).catch(() => {})
  }

  if (!session) return <div className="app"><Login onLogin={handleLogin} /></div>

  return (
    <div className={`erp-shell ${collapsed ? 'is-collapsed' : ''} ${mobileOpen ? 'mobile-nav-open' : ''}`}>
      <aside className="sidebar">
        <div className="sidebar-brand"><ProductMark size={32} /><span><b>Medtrova</b><small>Enterprise</small></span>
          <button className="collapse-btn" onClick={() => setCollapsed(!collapsed)} aria-label="Collapse sidebar"><Icon name="chevron" /></button></div>
        <div className="workspace-card">
          <span className="workspace-logo">{portalMark(user)}</span>
          <span><small>{portalLabel(user)}</small><b>{workspaceName(user)}</b></span><Icon name="chevron" size={14} />
        </div>
        <nav className="sidebar-nav">
          {navGroups.map((group) => <div className="nav-group" key={group.label}>
            <div className="nav-group-label">{group.label}</div>
            {group.items.map((item) => {
              const badge = item.badge === 'insights' ? platform?.insights?.length : item.badge
              return <NavLink key={item.id} to={item.to} title={item.label}>
                <Icon name={item.icon} /><span>{item.label}</span>{badge ? <em>{badge}</em> : null}
              </NavLink>
            })}
          </div>)}
        </nav>
        <div className="sidebar-footer">
          <div className="user-avatar">{user.name.split(' ').map((x) => x[0]).slice(0, 2).join('')}</div>
          <span><b>{user.name}</b><small>{user.designation || user.role}</small></span>
          <button onClick={logout} title="Sign out"><Icon name="arrow" /></button>
        </div>
      </aside>
      {mobileOpen && <button className="mobile-scrim" onClick={() => setMobileOpen(false)} aria-label="Close navigation" />}
      <section className="shell-main">
        <header className="command-bar">
          <button className="mobile-menu" onClick={() => setMobileOpen(true)} aria-label="Open navigation"><Icon name="menu" /></button>
          <div className="breadcrumb"><span>Medtrova</span><Icon name="chevron" size={13} /><b>{active?.label || 'Overview'}</b></div>
          <button className="global-search" onClick={() => setPalette(true)}><Icon name="search" /><span>Search anything…</span><kbd>Ctrl K</kbd></button>
          <div className="command-actions">
            <select className="scope-select" value={workspace} aria-label="Workspace scope"
              onChange={(e) => { setWorkspace(e.target.value); localStorage.setItem('vv-workspace', e.target.value) }}>
              <option value="all">All India workspace</option><option value="north">North region</option><option value="west">West region</option><option value="south">South region</option>
            </select>
            {isDemo() && <span className="demo-badge">portfolio demo</span>}
            <button className="icon-button" onClick={() => setTheme(theme === 'dark' ? 'light' : 'dark')} title="Toggle theme" aria-label="Toggle color theme"><Icon name={theme === 'dark' ? 'sun' : 'moon'} /></button>
            <div className="notification-anchor"><button className="icon-button" onClick={() => setNotificationOpen(!notificationOpen)} title="Notifications" aria-label="Open notifications"><Icon name="bell" />
              {(platform?.notifications || []).some((n) => !n.read_on) && <i />}</button>
              <NotificationPanel open={notificationOpen} data={platform} onClose={() => setNotificationOpen(false)} onRead={markRead} />
            </div>
            <button className="top-avatar" onClick={logout} title="Sign out">{user.name.split(' ').map((x) => x[0]).slice(0,2).join('')}</button>
          </div>
        </header>
        <div className="route-frame">
          <Routes>
            <Route path="/overview" element={<OpsOverview user={user} />} />
            <Route path="/crm" element={<Guard user={user} permission="crm.view"><ModuleWorkspace module="crm" user={user} /></Guard>} />
            <Route path="/clients" element={<Guard user={user} permission="clients.view"><Clients /></Guard>} />
            <Route path="/vendors" element={<Guard user={user} permission="vendors.view"><ModuleWorkspace module="vendors" user={user} /></Guard>} />
            <Route path="/sales" element={<Guard user={user} permission="sales.view"><Orders user={user} /></Guard>} />
            <Route path="/fleet" element={<Guard user={user} permission="assets.view"><Fleet user={user} /></Guard>} />
            <Route path="/installations" element={<Guard user={user} permission="installations.view"><ModuleWorkspace module="installations" user={user} /></Guard>} />
            <Route path="/contracts" element={<Guard user={user} permission="contracts.view"><ModuleWorkspace module="contracts" user={user} /></Guard>} />
            <Route path="/maintenance" element={<Guard user={user} permission="maintenance.view"><ModuleWorkspace module="maintenance" user={user} /></Guard>} />
            <Route path="/service" element={<Guard user={user} permission="service.view"><Service user={user} /></Guard>} />
            <Route path="/prescriptions" element={<Guard user={user} permission="prescriptions.view" roles={['doctor', 'receptionist']}><PrescriptionWorkspace user={user} /></Guard>} />
            <Route path="/inventory" element={<Guard user={user} permission="inventory.view"><Inventory user={user} /></Guard>} />
            <Route path="/procurement" element={<Guard user={user} permission="procurement.view"><ModuleWorkspace module="procurement" user={user} /></Guard>} />
            <Route path="/finance" element={<Guard user={user} permission="finance.view"><Orders user={user} /></Guard>} />
            <Route path="/feedback" element={<Guard user={user} permissions={['feedback.view','feedback.submit']}><ModuleWorkspace module="feedback" user={user} /></Guard>} />
            <Route path="/reports" element={<Guard user={user} permission="reports.view"><ModuleWorkspace module="reports" user={user} /></Guard>} />
            <Route path="/insights" element={<Guard user={user} permission="insights.view"><ModuleWorkspace module="insights" user={user} /></Guard>} />
            <Route path="/team" element={<Guard user={user} permission="users.view"><Team user={user} /></Guard>} />
            <Route path="/audit" element={<Guard user={user} permission="audit.view"><ModuleWorkspace module="audit" user={user} /></Guard>} />
            <Route path="/data" element={<Guard user={user} permission="data.view"><Dictionary /></Guard>} />
            <Route path="/data-quality" element={<Guard user={user} permission="data.view"><DataQuality role={BI_ROLE[user.role] || 'leadership'} /></Guard>} />
            <Route path="/clinical-bi" element={<Dashboard role={BI_ROLE[user.role] || 'leadership'} />} />
            <Route path="*" element={<Navigate to="/overview" replace />} />
          </Routes>
        </div>
      </section>
      <CommandPalette open={palette} onClose={() => setPalette(false)} navItems={navItems} />
    </div>
  )
}
