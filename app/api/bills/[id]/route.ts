import { authorizeCustomerBill, loadBillView } from '@/lib/bill-access'
import { toCustomerBill } from '@/lib/bill-public'
import { json, route } from '@/lib/http'

export const GET = route<{ params: Promise<{ id: string }> }>(async (req, { params }) => {
  const { id } = await params
  const key = new URL(req.url).searchParams.get('key')
  const { deviceHash } = await authorizeCustomerBill(id, key)
  const bill = await loadBillView(id)
  return json({ bill: toCustomerBill(bill, deviceHash) })
})
