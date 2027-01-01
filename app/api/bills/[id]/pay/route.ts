import { Prisma } from '@prisma/client'
import { z } from 'zod'
import { prisma } from '@/lib/db'
import { authorizeCustomerBill } from '@/lib/bill-access'
import { HttpError, json, parseBody, route } from '@/lib/http'
import { rateLimit } from '@/lib/rate-limit'
import { notifyOps } from '@/lib/realtime-server'
import { getSettings } from '@/lib/settings'

const schema = z.object({
  key: z.string().max(100).optional(),
  method: z.enum(['CASH', 'BKASH', 'NAGAD', 'ROCKET']),
  senderNumber: z.string().trim().transform((p) => p.replace(/^(\+?88)/, '').replace(/[\s-]/g, '')).optional(),
  trxId: z.string().trim().toUpperCase().optional(),
})

/** Customer submits cash intent or a manual wallet TrxID. Never marks a bill PAID — staff must verify. */
export const POST = route<{ params: Promise<{ id: string }> }>(async (req, { params }) => {
  const { id } = await params
  const body = await parseBody(req, schema)
  const { bill } = await authorizeCustomerBill(id, body.key ?? null)
  await rateLimit(`pay:${bill.id}`, 8, 600)

  if (bill.status === 'PENDING_VERIFICATION' && bill.paymentMethod === body.method && bill.trxId === body.trxId) {
    return json({ ok: true, status: bill.status })
  }
  if (bill.status === 'PENDING_COLLECTION' && body.method === 'CASH') return json({ ok: true, status: bill.status })
  if (bill.status !== 'OPEN' && bill.status !== 'PENDING_COLLECTION') throw new HttpError(409, 'This bill can no longer be changed')
  if (bill.total <= 0) throw new HttpError(400, 'Nothing to pay yet')

  const s = await getSettings()
  const enabled = { CASH: s.cashEnabled, BKASH: s.bkashEnabled && !!s.bkashNumber, NAGAD: s.nagadEnabled && !!s.nagadNumber, ROCKET: s.rocketEnabled && !!s.rocketNumber }
  if (!enabled[body.method]) throw new HttpError(400, 'This payment method is not available')

  let data: Prisma.BillUpdateInput
  if (body.method === 'CASH') {
    data = { paymentMethod: 'CASH', status: 'PENDING_COLLECTION', senderNumber: null, trxId: null, submittedAt: new Date() }
  } else {
    if (!body.senderNumber || !/^01[3-9]\d{8}$/.test(body.senderNumber)) throw new HttpError(400, 'Enter the wallet number you paid from')
    if (!body.trxId || !/^[A-Z0-9]{8,12}$/.test(body.trxId)) throw new HttpError(400, 'Enter a valid Transaction ID (8–12 letters/numbers)')
    data = { paymentMethod: body.method, status: 'PENDING_VERIFICATION', senderNumber: body.senderNumber, trxId: body.trxId, submittedAt: new Date() }
  }

  try {
    await prisma.$transaction(async (tx) => {
      const updated = await tx.bill.updateMany({ where: { id: bill.id, status: bill.status, updatedAt: bill.updatedAt }, data: data as Prisma.BillUpdateManyMutationInput })
      if (updated.count === 0) throw new HttpError(409, 'The bill changed. Please refresh and try again.')
      if (bill.tableSessionId) {
        await tx.tableSession.update({ where: { id: bill.tableSessionId }, data: { status: 'BILL_REQUESTED' } })
      }
      await tx.alert.create({
        data: {
          type: 'PAYMENT_SUBMITTED',
          billId: bill.id,
          tableNumber: bill.tableNumber,
          message:
            body.method === 'CASH'
              ? `${bill.tableNumber ? `Table ${bill.tableNumber}` : `Bill #${bill.billNumber}`} will pay cash`
              : `${body.method} payment submitted for ${bill.tableNumber ? `Table ${bill.tableNumber}` : `Bill #${bill.billNumber}`} — TrxID ${body.trxId}`,
        },
      })
    })
  } catch (e) {
    if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === 'P2002') {
      throw new HttpError(409, 'This Transaction ID has already been used', 'TRX_USED')
    }
    throw e
  }
  await notifyOps('bills', { billId: bill.id, sound: true })
  return json({ ok: true })
})
