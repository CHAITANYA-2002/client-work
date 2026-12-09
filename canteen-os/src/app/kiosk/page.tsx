import { kioskActive } from '@/lib/auth'
import { LangProvider } from '@/components/Lang'
import { getLang } from '@/lib/lang-server'
import { getCanteen } from '@/lib/store'
import { Kiosk } from './Kiosk'
import { KioskUnlock } from './KioskUnlock'

export const metadata = { title: 'Order here' }
export const dynamic = 'force-dynamic'

export default async function KioskPage() {
  const canteen = await getCanteen()
  if (!(await kioskActive())) return <KioskUnlock canteen={canteen.name} />
  return (
    <LangProvider initial={await getLang()}>
      <Kiosk canteen={canteen.name} site={canteen.site} upi={canteen.upi} />
    </LangProvider>
  )
}
