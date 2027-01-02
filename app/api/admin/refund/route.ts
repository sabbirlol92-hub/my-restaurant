import { z } from 'zod'
import { prisma } from '@/lib/db'
import { audit } from '@/lib/audit'
import { HttpError, json, parseBody, route } from '@/lib/http'
import { paymentParts } from '@/lib/money'
import { notifyOps } from '@/lib/realtime-server'
import { notifyOwner } from '@/lib/telegram'
import { requireStaff } from '@/lib/staff-auth'

/** Full refund of a paid bill. Wallet money is sent back by hand. */
export const POST = route(async (req) => {
  const me = await requireStaff('billing.refund')
  const b = await parseBody(req, z.object({ id: z.string().max(40), reason: z.string().trim().min(1).max(200) }))
  await prisma.$transaction(async (tx) => {
    const r = await tx.bill.updateMany({ where: { id: b.id, status: 'PAID' }, data: { status: 'REFUNDED', refundNote: `${b.reason} (${me.name})` } })
    if (!r.count) throw new HttpError(409, 'Only a paid bill can be refunded')
    const bill = await tx.bill.findUniqueOrThrow({ where: { id: b.id } })
    const cash = paymentParts(bill).filter((p) => p.method === 'CASH').reduce((s, p) => s + p.amount, 0)
    const shift = await tx.shift.findFirst({ where: { closedAt: null } })
    // Cash taken in an earlier shift comes out of today's drawer.
    if (cash && shift && bill.paidAt && bill.paidAt < shift.openedAt) await tx.expense.create({ data: { item: `Refund bill #${bill.billNumber}`, amount: cash, createdBy: me.name, fromDrawer: true, refund: true } })
    if (bill.tableSessionId) await tx.tableSession.updateMany({ where: { id: bill.tableSessionId, status: { not: 'CLOSED' } }, data: { status: 'CLOSED', closedAt: new Date(), closedById: me.id, closeReason: 'REFUNDED' } })
    await audit(tx, { staffId: me.id, action: 'BILL_REFUNDED', entity: 'Bill', entityId: bill.id, details: { total: bill.total, reason: b.reason } })
  })
  await notifyOwner(`↩️ Refund হয়েছে\nকারণ: ${b.reason}\nস্টাফ: ${me.name}`)
  await notifyOps('bills', { billId: b.id })
  return json({ ok: true })
})
