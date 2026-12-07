import type { Metadata } from 'next'
import Link from 'next/link'
import { LogoMark } from '@/components/Logo'
import { DISH_PHOTOS } from '@/lib/dish-photos'

export const metadata: Metadata = { title: 'Photo credits' }

export default function Credits() {
  const rows = Object.entries(DISH_PHOTOS)
  return (
    <main className="mx-auto min-h-screen max-w-3xl bg-paper px-5 py-10">
      <Link href="/" className="inline-flex items-center gap-3">
        <LogoMark size={36} />
        <span className="font-display text-xl font-semibold">Rasoi</span>
      </Link>
      <h1 className="mt-8 text-4xl font-semibold">Photo credits</h1>
      <p className="mt-2 text-sm text-mute">Dish photos come from Wikimedia Commons and are used under the licence shown. Thank you to every photographer.</p>
      <ul className="mt-6 divide-y divide-line-2 rounded-2xl border border-line bg-card">
        {rows.map(([dish, p]) => (
          <li key={dish} className="flex items-center gap-4 px-4 py-3 text-sm">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={p.src} alt="" loading="lazy" className="h-12 w-12 shrink-0 rounded-xl bg-line-2 object-cover" />
            <span className="min-w-0 flex-1">
              <span className="block font-semibold">{dish}</span>
              <span className="text-mute">
                {p.author} · {p.license}
              </span>
            </span>
            <a href={p.source} target="_blank" rel="noopener noreferrer" className="shrink-0 text-xs font-semibold text-leaf underline-offset-2 hover:underline">
              Source
            </a>
          </li>
        ))}
      </ul>
    </main>
  )
}
