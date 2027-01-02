import { z } from 'zod'
import { prisma } from '@/lib/db'
import { audit } from '@/lib/audit'
import { HttpError, json, parseBody, route } from '@/lib/http'
import { notifyOps } from '@/lib/realtime-server'
import { requireStaff } from '@/lib/staff-auth'

export const GET = route(async (req) => {
  const billing = new URL(req.url).searchParams.get('view') === 'billing'
  await requireStaff(billing ? 'billing.verify' : 'kds.use')
  if (billing) {
    return json(await prisma.bill.findMany({ where: { status: { in: ['PENDING_COLLECTION', 'PENDING_VERIFICATION'] } }, orderBy: { createdAt: 'asc' },
      select: { id: true, billNumber: true, mode: true, tableNumber: true, total: true, status: true, paymentMethod: true, senderNumber: true, trxId: true } }))
  }
  return json(await prisma.order.findMany({
    where: { status: { in: ['PLACED', 'ACCEPTED', 'PREPARING'] }, NOT: { mode: { not: 'DINE_IN' }, bill: { status: 'OPEN' } } },
    orderBy: { createdAt: 'asc' }, include: { items: true } }))
})

const schema = z.discriminatedUnion('action', [
  z.object({ action: z.literal('advance'), id: z.string(), from: z.enum(['PLACED', 'ACCEPTED', 'PREPARING']) }),
  z.object({ action: z.literal('paid'), id: z.string(), expected: z.number().int().optional() }),
  z.object({ action: z.literal('ready'), id: z.string() }),
])

export const POST = route(async (req) => {
  const b = await parseBody(req, schema)
  if (b.action === 'advance') {
    await requireStaff('kds.use')
    const data = {
      PLACED: { status: 'ACCEPTED' as const, acceptedAt: new Date() },
      ACCEPTED: { status: 'PREPARING' as const, preparingAt: new Date() },
      PREPARING: { status: 'READY' as const, readyAt: new Date() },
    }[b.from]
    const r = await prisma.order.updateMany({ where: { id: b.id, status: b.from }, data })
    if (!r.count) throw new HttpError(409, 'Already updated')
    const o = await prisma.order.findUniqueOrThrow({ where: { id: b.id } })
    await notifyOps('orders', { billId: o.billId })
    return json({ ok: true })
  }
  if (b.action === 'ready') {
    await requireStaff('kds.use')
    const r = await prisma.order.updateMany({ where: { id: b.id, status: { in: ['ACCEPTED', 'PREPARING'] } }, data: { status: 'READY', readyAt: new Date() } })
    if (!r.count) throw new HttpError(409, 'Already updated')
    const o = await prisma.order.findUniqueOrThrow({ where: { id: b.id } })
    await notifyOps('orders', { billId: o.billId })
    return json({ ok: true })
  }
  const staff = await requireStaff('billing.verify')
  await prisma.$transaction(async (tx) => {
    const r = await tx.bill.updateMany({ where: { id: b.id, status: { in: ['PENDING_COLLECTION', 'PENDING_VERIFICATION'] } }, data: { status: 'PAID', paidAt: new Date(), verifiedById: staff.id } })
    if (!r.count) throw new HttpError(409, 'Already updated')
    const bill = await tx.bill.findUniqueOrThrow({ where: { id: b.id } })
    if (b.expected !== undefined && bill.total !== b.expected) throw new HttpError(409, 'The total changed. Please check the bill again.')
    await tx.alert.updateMany({ where: { billId: bill.id, status: { not: 'RESOLVED' } }, data: { status: 'RESOLVED', resolvedAt: new Date(), resolvedById: staff.id } })
    await audit(tx, { staffId: staff.id, action: 'PAYMENT_APPROVED', entity: 'Bill', entityId: bill.id, details: { total: bill.total, method: bill.paymentMethod, trxId: bill.trxId } })
  })
  await notifyOps('bills', { billId: b.id })
  return json({ ok: true })
})
