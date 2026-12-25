import { useDesk } from './desk/store'
import { Mark } from './ui/icons'

/** The demo has no passwords: you choose whose desk to open. */
export function SignIn({ onDone }: { onDone: () => void }) {
  const { desk, act } = useDesk()
  return (
    <main className="sign-in">
      <p className="brand"><Mark />Accrova</p>
      <h1>Who is working?</h1>
      <ul>
        {desk.users.map((user) => (
          <li key={user.id}><button type="button" onClick={() => { act({ do: 'me', id: user.id }); onDone() }}><b>{user.name}</b><span>{user.role}</span></button></li>
        ))}
      </ul>
      <p className="small">This is a demo, so there is no password.</p>
    </main>
  )
}
