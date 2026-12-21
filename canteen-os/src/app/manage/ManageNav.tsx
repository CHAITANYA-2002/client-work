'use client'

import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { BarChart3, BookOpenText, Boxes, Building2, ChefHat, ExternalLink, FileSpreadsheet, LogOut, MonitorPlay, ReceiptIndianRupee, ReceiptText, Settings, TabletSmartphone, Users } from 'lucide-react'
import { Logo } from '@/components/Logo'
import { staffLogoutAction } from '../actions'
import { OutletSwitch } from './OutletSwitch'

const LINKS = [
  { href: '/manage', label: 'Dashboard', icon: BarChart3 },
  { href: '/manage/outlets', label: 'Outlets', icon: Building2 },
  { href: '/manage/menu', label: 'Menu & availability', icon: BookOpenText },
  { href: '/manage/orders', label: 'Orders & bills', icon: ReceiptText },
  { href: '/manage/customers', label: 'Employees & wallet', icon: Users },
  { href: '/manage/inventory', label: 'Grocery stock', icon: Boxes },
  { href: '/manage/reports', label: 'Reports', icon: FileSpreadsheet },
  { href: '/manage/settings', label: 'Settings', icon: Settings },
]

const SCREENS = [
  { href: '/pos', label: 'Billing counter', icon: ReceiptIndianRupee },
  { href: '/kiosk', label: 'Self-order kiosk', icon: TabletSmartphone },
  { href: '/kitchen', label: 'Kitchen display', icon: ChefHat },
  { href: '/tv', label: 'Token screen', icon: MonitorPlay },
]

export function ManageNav({ canteen, demo, outlets, scope }: { canteen: string; demo: boolean; outlets: { id: number; name: string }[]; scope: number | null }) {
  const path = usePathname()
  const screenOutlet = scope ?? outlets[0]?.id
  return (
    <aside className="no-print border-b border-line bg-card lg:sticky lg:top-0 lg:flex lg:h-screen lg:w-60 lg:shrink-0 lg:flex-col lg:border-b-0 lg:border-r">
      <div className="flex items-center justify-between px-5 py-4">
        <Link href="/">
          <Logo sub={canteen} />
        </Link>
      </div>
      <OutletSwitch outlets={outlets} value={scope} />
      <nav className="flex gap-1 overflow-x-auto px-3 pb-3 lg:flex-col lg:overflow-visible">
        {LINKS.map((l) => {
          const active = l.href === '/manage' ? path === l.href : path.startsWith(l.href)
          return (
            <Link key={l.href} href={l.href} className={`flex shrink-0 items-center gap-2.5 rounded-xl px-3 py-2 text-sm font-semibold transition ${active ? 'bg-ink text-white' : 'text-ink-2 hover:bg-paper'}`}>
              <l.icon size={17} />
              {l.label}
            </Link>
          )
        })}
      </nav>
      <div className="hidden px-3 lg:block">
        <div className="px-3 pb-1.5 pt-4 text-[11px] font-bold uppercase tracking-wider text-mute">Open screen</div>
        {SCREENS.map((s) => (
          <Link key={s.href} href={s.href === '/tv' && screenOutlet ? `/tv?outlet=${screenOutlet}` : s.href} target="_blank" className="flex items-center gap-2.5 rounded-xl px-3 py-2 text-sm font-medium text-ink-2 hover:bg-paper">
            <s.icon size={16} />
            {s.label}
            <ExternalLink size={12} className="ml-auto text-mute" />
          </Link>
        ))}
      </div>
      <div className="mt-auto hidden p-3 lg:block">
        {demo && <p className="mb-2 rounded-xl bg-saffron-soft px-3 py-2 text-[11px] text-brass-ink">Demo mode: sample orders keep flowing in so screens look live.</p>}
        <form action={staffLogoutAction}>
          <button className="flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-sm font-medium text-mute hover:bg-paper">
            <LogOut size={16} /> Sign out
          </button>
        </form>
      </div>
    </aside>
  )
}
