import { useState } from 'react'
import { DEMO_USERS, loginRequest } from '../api.js'
import Icon, { ProductMark } from '../components/Icons.jsx'

const PERSONAS = [
  { portal: 'employee', username: 'arjun.mehta', label: 'Employee', detail: 'Full business operations' },
  { portal: 'client', username: 'hospital.portal', label: 'Hospital', detail: 'Installed base & service' },
  { portal: 'doctor', username: 'dr.ananya.sharma', label: 'Doctor', detail: 'Consultation & prescriptions' },
  { portal: 'reception', username: 'reception.riya', label: 'Reception', detail: 'Letterhead print desk' },
  { portal: 'vendor', username: 'reliable.partner', label: 'OEM partner', detail: 'Orders & field quality' },
  { portal: 'super_admin', username: 'platform.owner', label: 'Super admin', detail: 'SaaS control plane' },
]

export default function Login({ onLogin }) {
  const [username, setUsername] = useState('arjun.mehta')
  const [password, setPassword] = useState('demo123')
  const [error, setError] = useState(null)
  const [busy, setBusy] = useState(false)

  const submit = async (nextUsername = username, nextPassword = password) => {
    setBusy(true); setError(null)
    try { onLogin(await loginRequest(nextUsername, nextPassword)) }
    catch (e) { setError(e.message) }
    finally { setBusy(false) }
  }

  const selectPersona = (persona) => {
    setUsername(persona.username); setPassword('demo123'); submit(persona.username, 'demo123')
  }

  return <div className="login-shell">
    <section className="login-story">
      <div className="login-brand"><ProductMark size={36} /><span><b>Medtrova</b><small>Enterprise</small></span></div>
      <div className="story-content"><span className="story-kicker">Equipment lifecycle operating system</span>
        <h1>From first lead to every machine’s last service call.</h1>
        <p>One multi-portal platform for companies that sell, install and maintain laboratory and diagnostic equipment.</p>
        <div className="lifecycle-line"><span>Lead</span><i /><span>Order</span><i /><span>Install</span><i /><span>AMC</span><i /><span>Service</span><i /><span>Invoice</span><i /><span>Insight</span></div>
        <div className="story-insight"><span className="insight-orb"><Icon name="insights" /></span><div><small>Recommended today</small><b>Bundle 14 overdue PM visits across 3 Jaipur sites</b><p>Expected impact: 23% less travel time and lower breakdown exposure.</p></div></div>
      </div>
      <div className="login-scale"><div><b>60</b><span>hospital clients</span></div><div><b>1,453</b><span>installed machines</span></div><div><b>3,600</b><span>historical tickets</span></div><div><b>80</b><span>OLTP tables</span></div></div>
    </section>
    <section className="login-panel"><div className="login-card enterprise-login">
      <div className="mobile-login-brand"><ProductMark size={34} /><b>Medtrova Enterprise</b></div>
      <span className="eyebrow">Secure workspace</span><h2>Welcome back</h2><p className="login-sub">Sign in to your organization portal.</p>
      <form onSubmit={(e) => { e.preventDefault(); submit() }}>
        <div className="field"><label>Username</label><input value={username} onChange={(e) => setUsername(e.target.value)} autoComplete="username" /></div>
        <div className="field"><div className="label-row"><label>Password</label><button type="button">Forgot password?</button></div><input type="password" value={password} onChange={(e) => setPassword(e.target.value)} autoComplete="current-password" /></div>
        <button className="btn full login-submit" disabled={busy || !username || !password}>{busy ? 'Verifying access…' : 'Sign in securely'}<Icon name="arrow" /></button>
        {error && <p className="auth-error">{error}</p>}
      </form>
      <div className="demo-divider"><span>Explore the portfolio demo</span></div>
      <div className="persona-grid">{PERSONAS.map((persona) => {
        const demo = DEMO_USERS.find((u) => u.username === persona.username)
        return <button key={persona.portal} disabled={busy} onClick={() => selectPersona(persona)}><span className={`persona-mark ${persona.portal}`}>{demo.name.split(' ').map((x) => x[0]).slice(0,2).join('')}</span><span><b>{persona.label}</b><small>{persona.detail}</small></span><Icon name="arrow" size={14} /></button>
      })}</div>
      <p className="demo-note"><Icon name="audit" size={14} /> All demo identities use <code>demo123</code>. Data is synthetic.</p>
      <div className="login-security"><span><i /> TLS-ready</span><span><i /> Granular RBAC</span><span><i /> Tenant isolation</span><span><i /> Full audit trail</span></div>
    </div></section>
  </div>
}
