import { notFound, redirect } from 'next/navigation'
import { employeeId, staffRole } from '@/lib/auth'
import { gstSplit, rupees } from '@/lib/money'
import { getBill } from '@/lib/orders'
import { getCanteen } from '@/lib/store'
import { istClock, prettyDate } from '@/lib/time'
import { AutoPrint } from './AutoPrint'

export const metadata = { title: 'Bill' }
export const dynamic = 'force-dynamic'

const MODE: Record<string, string> = { upi: 'UPI', cash: 'Cash', card: 'Card', wallet: 'Canteen wallet', counter: 'Pay at counter' }

export default async function BillPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ print?: string }> }) {
  const id = Number((await params).id)
  const { print } = await searchParams
  if (!Number.isInteger(id) || id <= 0) notFound()
  const [bill, role, emp] = await Promise.all([getBill(id), staffRole(), employeeId()])
  if (!bill) notFound()
  // The bill carries the outlet's own name, address and FSSAI number.
  const canteen = await getCanteen(bill.outlet_id)
  if (!role && !(emp && emp === bill.customer_id)) redirect(`/login?next=/bill/${id}`)

  const net = bill.total - bill.discount
  const tax = gstSplit(net, canteen.gst)
  return (
    <main className="mx-auto my-6 w-[300px] bg-[#fff] p-5 font-mono text-[12px] leading-relaxed text-black shadow-lg print:my-0 print:shadow-none">
      {print === '1' && <AutoPrint />}
      <div className="text-center">
        <div className="text-[15px] font-bold">{canteen.name}</div>
        <div>{canteen.site}</div>
        {canteen.gstin && <div>GSTIN: {canteen.gstin}</div>}
        {canteen.fssai && <div>FSSAI Lic. No: {canteen.fssai}</div>}
        <div className="mt-1">TAX INVOICE</div>
      </div>
      <div className="my-2 border-t border-dashed border-black" />
      <div className="flex justify-between">
        <span>Bill #{String(bill.id).padStart(6, '0')}</span>
        <span className="font-bold">Token {bill.token}</span>
      </div>
      <div>
        {prettyDate(bill.day)} · {istClock(bill.created_at)}
      </div>
      <div>{bill.customer ? `${bill.customer} (${bill.emp_code})` : 'Walk-in'}</div>
      <div className="my-2 border-t border-dashed border-black" />
      {bill.items.map((i, k) => (
        <div key={k} className="flex justify-between gap-2">
          <span>
            {i.qty} × {i.name}
          </span>
          <span>{rupees(i.price * i.qty, { decimals: true })}</span>
        </div>
      ))}
      <div className="my-2 border-t border-dashed border-black" />
      {bill.discount > 0 && (
        <div className="flex justify-between">
          <span>Discount</span>
          <span>-{rupees(bill.discount, { decimals: true })}</span>
        </div>
      )}
      <div className="flex justify-between">
        <span>Taxable value</span>
        <span>{rupees(tax.taxable, { decimals: true })}</span>
      </div>
      <div className="flex justify-between">
        <span>CGST {canteen.gst / 2}%</span>
        <span>{rupees(tax.cgst, { decimals: true })}</span>
      </div>
      <div className="flex justify-between">
        <span>SGST {canteen.gst / 2}%</span>
        <span>{rupees(tax.sgst, { decimals: true })}</span>
      </div>
      <div className="mt-1 flex justify-between text-[15px] font-bold">
        <span>TOTAL</span>
        <span>{rupees(net, { decimals: true })}</span>
      </div>
      <div className="flex justify-between">
        <span>Paid by</span>
        <span>{bill.payment_mode === 'counter' ? (bill.paid ? 'Paid at counter' : 'Due at counter') : (MODE[bill.payment_mode] ?? bill.payment_mode)}</span>
      </div>
      {bill.status === 'cancelled' && <div className="mt-2 text-center font-bold">*** CANCELLED ***</div>}
      <div className="my-2 border-t border-dashed border-black" />
      <div className="text-center">Prices include GST · Thank you!</div>
      <div className="no-print mt-4 text-center font-sans">
        <AutoPrint button />
      </div>
    </main>
  )
}
