import Link from 'next/link'
import { Boxes, PackagePlus, ReceiptText, Plus } from 'lucide-react'

const TABS = [
  { key: 'stock', href: '/manage/inventory', label: 'Stock', icon: Boxes },
  { key: 'bills', href: '/manage/inventory/bills', label: 'Bills & suppliers', icon: ReceiptText },
] as const

/** Header shared by every grocery page: title, the two views, and the two "add" buttons. */
export function InventoryHeader({ active, title, sub }: { active: (typeof TABS)[number]['key'] | 'none'; title: string; sub?: React.ReactNode }) {
  return (
    <div>
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-extrabold tracking-tight">{title}</h1>
          {sub && <p className="mt-1 text-sm text-mute">{sub}</p>}
        </div>
        <div className="flex flex-wrap gap-2">
          <Link href="/manage/inventory/items/new" className="btn btn-ghost">
            <Plus size={16} /> New item
          </Link>
          <Link href="/manage/inventory/purchase" className="btn btn-primary">
            <PackagePlus size={16} /> Enter purchase bill
          </Link>
        </div>
      </div>
      <nav className="mt-4 flex gap-1 border-b border-line">
        {TABS.map((t) => (
          <Link
            key={t.key}
            href={t.href}
            className={`-mb-px flex items-center gap-2 border-b-2 px-3 py-2 text-sm font-semibold ${active === t.key ? 'border-ink text-ink' : 'border-transparent text-mute hover:text-ink'}`}
          >
            <t.icon size={16} /> {t.label}
          </Link>
        ))}
      </nav>
    </div>
  )
}
