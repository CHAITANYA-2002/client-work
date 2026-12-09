import { requireStaffPage } from '@/lib/auth'
import { LangProvider } from '@/components/Lang'
import { getLang } from '@/lib/lang-server'
import { Kitchen } from './Kitchen'

export const metadata = { title: 'Kitchen display' }
export const dynamic = 'force-dynamic'

export default async function KitchenPage() {
  const role = await requireStaffPage('kitchen', '/kitchen')
  return (
    <LangProvider initial={await getLang()}>
      <Kitchen role={role} />
    </LangProvider>
  )
}
