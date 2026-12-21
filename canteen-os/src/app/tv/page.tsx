import Link from 'next/link'
import { headers } from 'next/headers'
import QRCode from 'qrcode'
import { Logo } from '@/components/Logo'
import { listOutlets } from '@/lib/outlets'
import { TokenBoard } from './TokenBoard'

export const metadata = { title: 'Token screen' }
export const dynamic = 'force-dynamic'

/** /tv?outlet=2 shows that outlet's tokens. With several outlets and none chosen, pick one first. */
export default async function TvPage({ searchParams }: { searchParams: Promise<{ outlet?: string }> }) {
  const asked = Number((await searchParams).outlet)
  const outlets = await listOutlets()
  const outlet = outlets.find((o) => o.id === asked) ?? (outlets.length === 1 ? outlets[0] : null)
  if (!outlet) {
    return (
      <main className="grid min-h-screen place-items-center bg-night px-6 text-white">
        <div className="w-full max-w-md">
          <Logo dark sub="Token screen" />
          <h1 className="mt-8 text-2xl font-semibold">Which outlet is this TV at?</h1>
          <div className="mt-5 space-y-2">
            {outlets.map((o) => (
              <Link key={o.id} href={`/tv?outlet=${o.id}`} className="block rounded-2xl bg-white/10 px-5 py-4 text-lg font-semibold hover:bg-white/15">
                {o.name}
                {o.site && <span className="block text-sm font-normal text-white/60">{o.site}</span>}
              </Link>
            ))}
          </div>
        </div>
      </main>
    )
  }
  const h = await headers()
  const host = h.get('x-forwarded-host') ?? h.get('host') ?? 'localhost:5440'
  const proto = h.get('x-forwarded-proto') ?? (host.startsWith('localhost') ? 'http' : 'https')
  const qr = await QRCode.toDataURL(`${proto}://${host}/app`, { margin: 1, width: 180 })
  return <TokenBoard qr={qr} outletId={outlet.id} />
}
