import { useCallback, useEffect, useState } from 'react'
import { apiGet, apiPatch } from '../api.js'
import { useToast } from '../components/useToast.jsx'

const ROLE_PILL = {
  admin: 'bad', leadership: 'violet', operations: 'info',
  finance: 'good', technician: 'warn',
}

export default function Team({ user }) {
  const [data, setData] = useState(null)
  const [err, setErr] = useState(null)
  const [toast, notify] = useToast()

  const load = useCallback(() => {
    apiGet('ops/users').then(setData).catch((e) => setErr(e.message))
  }, [])

  useEffect(load, [load])

  const toggle = async (u) => {
    if (u.active && !window.confirm(
      `Deactivate ${u.full_name}? They will no longer be able to sign in, `
      + `and their ${u.active_tickets || 0} active ticket(s) will need reassignment.`)) return
    try {
      await apiPatch(`ops/users/${u.user_id}/active`, { active: !u.active })
      notify(`${u.full_name} ${u.active ? 'deactivated' : 'reactivated'}`)
      load()
    } catch (e) { notify(e.message, true) }
  }

  if (err) return <div className="error">Failed to load: {err}</div>
  if (!data) return <div className="loading">Loading team…</div>

  return (
    <main className="page">
      <h1>Team &amp; Access</h1>
      <p className="sub">
        Employee accounts and their platform roles. Deactivated accounts can no longer sign in —
        the API rejects them at login, not just the UI.
      </p>
      <div className="card">
        <table>
          <thead>
            <tr>
              <th>Name</th><th>Username</th><th>Role</th>
              <th className="num">Active tickets</th><th>Status</th><th>Action</th>
            </tr>
          </thead>
          <tbody>
            {data.users.map((u) => (
              <tr key={u.user_id} style={{ opacity: u.active ? 1 : 0.45 }}>
                <td>{u.full_name}{u.username === user.username && <span style={{ color: 'var(--accent)' }}> (you)</span>}</td>
                <td style={{ fontFamily: 'Consolas, monospace', fontSize: 12.5 }}>{u.username}</td>
                <td><span className={`pill ${ROLE_PILL[u.role]}`}>{u.role}</span></td>
                <td className="num">{u.role === 'technician' ? u.active_tickets : '—'}</td>
                <td>{u.active ? <span className="pill good">active</span> : <span className="pill">disabled</span>}</td>
                <td>
                  {u.username !== user.username && (
                    <button className="btn small ghost" onClick={() => toggle(u)}>
                      {u.active ? 'Deactivate' : 'Reactivate'}
                    </button>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {toast}
    </main>
  )
}
