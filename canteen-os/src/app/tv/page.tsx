import { headers } from 'next/headers'
import QRCode from 'qrcode'
import { TokenBoard } from './TokenBoard'

export const metadata = { title: 'Token screen' }
export const dynamic = 'force-dynamic'

export default async function TvPage() {
  const h = await headers()
  const host = h.get('x-forwarded-host') ?? h.get('host') ?? 'localhost:5440'
  const proto = h.get('x-forwarded-proto') ?? (host.startsWith('localhost') ? 'http' : 'https')
  const qr = await QRCode.toDataURL(`${proto}://${host}/app`, { margin: 1, width: 180 })
  return <TokenBoard qr={qr} />
}
