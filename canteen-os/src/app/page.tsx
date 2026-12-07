import Link from 'next/link'
import { headers } from 'next/headers'
import QRCode from 'qrcode'
import { ArrowRight, BarChart3, ChefHat, MonitorPlay, ReceiptIndianRupee, Smartphone, TabletSmartphone } from 'lucide-react'
import { Logo } from '@/components/Logo'
import { DEMO_MODE } from '@/lib/db'
import { getCanteen } from '@/lib/store'

export const dynamic = 'force-dynamic'

const SCREENS = [
  { href: '/manage', icon: BarChart3, title: 'Manager console', text: 'Sales dashboard, dish analytics, menu, employees, wallet, reports.', who: 'Manager · PIN 1234', tone: 'bg-leaf text-saffron' },
  { href: '/pos', icon: ReceiptIndianRupee, title: 'Billing counter', text: 'Fast POS: tap dishes, pick employee, take UPI / cash / card / wallet, print bill.', who: 'Cashier · PIN 1111', tone: 'bg-saffron text-night' },
  { href: '/kiosk', icon: TabletSmartphone, title: 'Self-order kiosk', text: 'Tablet at the counter: people order themselves, get a token and pay at pickup or by wallet.', who: 'Start with PIN 1111', tone: 'bg-saffron-soft text-brass-ink' },
  { href: '/kitchen', icon: ChefHat, title: 'Kitchen display', text: 'Live KOT tickets by station with timers. Mark ready, mark sold out from the kitchen.', who: 'Kitchen · PIN 2222', tone: 'bg-night text-saffron' },
  { href: '/tv', icon: MonitorPlay, title: 'Token screen', text: 'For the TV at the pickup counter: preparing and ready-to-collect tokens.', who: 'No login', tone: 'bg-leaf-2 text-[#fffdf8]' },
]

export default async function Home() {
  const canteen = await getCanteen()
  const h = await headers()
  const host = h.get('x-forwarded-host') ?? h.get('host') ?? 'localhost:5440'
  const proto = h.get('x-forwarded-proto') ?? (host.startsWith('localhost') ? 'http' : 'https')
  const appUrl = `${proto}://${host}/app`
  const qr = await QRCode.toDataURL(appUrl, { margin: 1, width: 220, color: { dark: '#1c1913', light: '#ffffff' } })

  return (
    <main className="mx-auto max-w-6xl px-5 py-8 sm:py-12">
      <header className="flex items-center justify-between">
        <Logo sub={`${canteen.name} · ${canteen.site}`} />
        {DEMO_MODE && <span className="chip border border-saffron/40 bg-saffron-soft text-brass-ink">Demo · sample data</span>}
      </header>

      <section className="mt-10 grid gap-8 lg:grid-cols-[1.25fr_1fr] lg:items-end">
        <div>
          <p className="eyebrow text-brass-ink">Canteen system for a 24×7 office</p>
          <h1 className="mt-4 text-5xl font-semibold leading-[1.05] sm:text-6xl">
            Break is short.
            <br />
            <span className="italic text-leaf">The queue shouldn&apos;t be.</span>
          </h1>
          <p className="mt-4 max-w-xl text-[15px] leading-relaxed text-ink-2">
            Employees order from their desk like a food app, pay from the canteen wallet or at the counter, and walk in only when their token is ready. The counter bills in seconds, the kitchen
            sees every ticket live, and the manager sees what sells, when, and what to cook tomorrow.
          </p>
        </div>
        <div className="flex items-center gap-5 rounded-3xl bg-night p-5 text-[#fffdf8] shadow-xl">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={qr} alt="QR code for the employee app" className="h-32 w-32 rounded-lg" />
          <div>
            <div className="font-display flex items-center gap-2 text-xl font-semibold">
              <Smartphone size={18} className="text-saffron" /> Employee app
            </div>
            <p className="mt-1 text-sm text-white/60">Scan on your phone. Put this QR on every floor.</p>
            <p className="mt-2 text-xs text-white/60">
              Demo login: <span className="font-mono font-bold text-white">E10001</span> · PIN <span className="font-mono font-bold text-white">1234</span>
            </p>
            <Link href="/app" className="mt-3 inline-flex items-center gap-1 text-sm font-semibold text-saffron">
              Open here <ArrowRight size={15} />
            </Link>
          </div>
        </div>
      </section>

      <section className="mt-10 grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
        {SCREENS.map((s) => (
          <Link key={s.href} href={s.href} className="card group flex flex-col p-5 transition hover:-translate-y-0.5 hover:shadow-lg">
            <span className={`grid h-11 w-11 place-items-center rounded-xl ${s.tone}`}>
              <s.icon size={22} />
            </span>
            <h2 className="mt-4 text-xl font-semibold">{s.title}</h2>
            <p className="mt-1.5 flex-1 text-sm leading-relaxed text-mute">{s.text}</p>
            <div className="mt-4 flex items-center justify-between text-xs">
              <span className="font-mono font-semibold text-ink-2">{s.who}</span>
              <ArrowRight size={16} className="text-mute transition group-hover:translate-x-0.5 group-hover:text-leaf" />
            </div>
          </Link>
        ))}
      </section>

      <section className="card mt-10 p-6">
        <h2 className="text-2xl font-semibold">How one order moves</h2>
        <ol className="mt-4 grid gap-4 text-sm sm:grid-cols-5">
          {[
            ['Order', 'From the phone app or the counter POS'],
            ['Pay', 'UPI, cash, card or prepaid canteen wallet'],
            ['KOT', 'Ticket lands on the right kitchen station instantly'],
            ['Token', 'TV and phone show "ready", employee walks in'],
            ['Learn', 'Sales, peak hours, ratings and tomorrow’s prep plan'],
          ].map(([t, d], i) => (
            <li key={t} className="relative rounded-xl bg-paper p-4">
              <span className="font-display text-2xl text-saffron">0{i + 1}</span>
              <div className="mt-1 font-semibold">{t}</div>
              <p className="mt-1 text-mute">{d}</p>
            </li>
          ))}
        </ol>
      </section>

      <footer className="mt-10 text-center text-xs text-mute">Rasoi canteen system · prices include GST · all names and numbers in this demo are sample data ·{' '}
        <Link href="/credits" className="underline-offset-2 hover:underline">
          Photo credits
        </Link>
      </footer>
    </main>
  )
}
