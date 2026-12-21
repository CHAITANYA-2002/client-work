import { deviceOutlet, kioskOutlet, listOutlets } from '@/lib/auth'
import { LangProvider } from '@/components/Lang'
import { getLang } from '@/lib/lang-server'
import { getCanteen } from '@/lib/store'
import { Kiosk } from './Kiosk'
import { KioskUnlock } from './KioskUnlock'

export const metadata = { title: 'Order here' }
export const dynamic = 'force-dynamic'

export default async function KioskPage() {
  const outletId = await kioskOutlet()
  if (!outletId) {
    const [canteen, outlets, device] = await Promise.all([getCanteen(), listOutlets(), deviceOutlet()])
    const initial = outlets.find((o) => o.id === device)?.id ?? outlets[0]?.id ?? 1
    return <KioskUnlock canteen={canteen.name} outlets={outlets.map((o) => ({ id: o.id, name: o.name, site: o.site }))} initialOutlet={initial} />
  }
  const canteen = await getCanteen(outletId)
  return (
    <LangProvider initial={await getLang()}>
      <Kiosk canteen={canteen.name} site={canteen.site} upi={canteen.upi} outletId={outletId} />
    </LangProvider>
  )
}
