import { z } from 'zod'
import { prisma } from '@/lib/db'
import { audit } from '@/lib/audit'
import { HttpError, json, parseBody, route } from '@/lib/http'
import { formatBDT, paymentParts } from '@/lib/money'
import { recomputeBill } from '@/lib/pricing'
import { notifyOps } from '@/lib/realtime-server'
import { requireStaff } from '@/lib/staff-auth'
import { notifyOwner } from '@/lib/telegram'
import { releasePaidTables } from '@/lib/table-session'

export const GET = route(async () => {
  await requireStaff('billing.verify')
  await releasePaidTables()
  // Bangladesh has no daylight saving, so a fixed +06:00 offset is safe.
  const today = new Date(Date.now() + 6 * 3600_000).toISOString().slice(0, 10)
  const [tables, items, restaurant, bills, shift, lastShift] = await Promise.all([
    prisma.diningTable.findMany({ where: { active: true }, orderBy: { number: 'asc' }, select: { id: true, number: true, zone: true,
      sessions: { where: { status: { not: 'CLOSED' } }, orderBy: { startedAt: 'desc' }, take: 1, select: { id: true, startedAt: true,
        bill: { select: { id: true, billNumber: true, mode: true, tableNumber: true, status: true, paymentMethod: true, trxId: true, senderNumber: true, subtotal: true, vat: true, serviceCharge: true, deliveryFee: true, total: true, discount: true, discountReason: true,
          orders: { where: { status: { notIn: ['REJECTED', 'CANCELLED'] } }, orderBy: { createdAt: 'asc' }, select: { items: { select: { id: true, name: true, qty: true, unitPrice: true, lineTotal: true, modifiers: true } } } } } } } } } }),
    prisma.menuItem.findMany({ where: { active: true, inStock: true, category: { active: true } }, orderBy: { name: 'asc' }, select: { id: true, name: true, price: true, imageUrl: true, category: { select: { imageUrl: true, name: true, sort: true } }, modifierGroups: { orderBy: { sort: 'asc' }, include: { options: { orderBy: { sort: 'asc' } } } } } }),
    prisma.settings.findUnique({ where: { id: 1 }, select: { vatPercent: true, serviceChargePercent: true, serviceChargeDineInOnly: true, restaurantName: true, address: true, phone: true, binNumber: true, paidTableFreeMinutes: true } }),
    prisma.bill.findMany({ where: { status: 'PAID', paidAt: { gte: new Date(`${today}T00:00:00+06:00`) } }, select: { paymentMethod: true, payments: true, total: true } }),
    prisma.shift.findFirst({ where: { closedAt: null } }),
    prisma.shift.findFirst({ where: { closedAt: { not: null } }, orderBy: { closedAt: 'desc' } }),
  ])
  const combos = await prisma.comboTemplate.findMany({ where: { active: true }, include: { steps: { orderBy: { sort: 'asc' }, include: { options: { where: { active: true }, orderBy: { sort: 'asc' } } } } } })
  const sums: Record<string, { method: string; total: number; count: number }> = {}
  for (const b of bills) for (const p of paymentParts(b)) {
    const row = (sums[p.method] ??= { method: p.method, total: 0, count: 0 })
    row.total += p.amount
    row.count += 1
  }
  // Best sellers of the last 30 days, for the cashier's Popular row.
  const sold = await prisma.orderItem.groupBy({ by: ['menuItemId'], where: { menuItemId: { not: null }, order: { createdAt: { gte: new Date(Date.now() - 30 * 86400_000) }, status: { notIn: ['REJECTED', 'CANCELLED'] } } }, _sum: { qty: true }, orderBy: { _sum: { qty: 'desc' } }, take: 30 })
  const popular = sold.map((s) => s.menuItemId)
  return json({ popular, combos, tables, items, restaurant, today, paid: Object.values(sums), shift, lastShift })
})

const id = z.string().max(40)
const schema = z.discriminatedUnion('action', [
  z.object({ action: z.literal('free'), sessionId: id }),
  z.object({ action: z.literal('merge'), sessionId: id, otherSessionId: id }),
  z.object({ action: z.literal('discount'), billId: id, amount: z.number().int().min(0), reason: z.string().trim().max(200) }),
  z.object({ action: z.literal('openShift'), cash: z.number().int().min(0).max(100_000_000) }),
  z.object({ action: z.literal('closeShift'), cash: z.number().int().min(0).max(100_000_000) }),
  z.object({ action: z.literal('move'), sessionId: id, tableId: id }),
  z.object({ action: z.literal('voidItem'), itemId: id, reason: z.string().trim().min(1).max(200) }),
  z.object({ action: z.literal('drawerExpense'), item: z.string().trim().min(1).max(80), amount: z.number().int().positive().max(100_000_000) }),
  z.object({ action: z.literal('minutes'), value: z.number().int().min(5).max(240) }),
])

export const POST = route(async (req) => {
  const b = await parseBody(req, schema)
  const me = await requireStaff(['free', 'move', 'merge'].includes(b.action) ? 'tables.close' : 'billing.verify')
  let warn = ''
  await prisma.$transaction(async (tx) => {
    if (b.action === 'drawerExpense') {
      if (!(await tx.shift.count({ where: { closedAt: null } }))) throw new HttpError(409, 'Start a shift first')
      await tx.expense.create({ data: { item: b.item, amount: b.amount, createdBy: me.name, fromDrawer: true } })
    } else if (b.action === 'minutes') {
      await tx.settings.update({ where: { id: 1 }, data: { paidTableFreeMinutes: b.value } })
    } else if (b.action === 'voidItem') {
      const item = await tx.orderItem.findUniqueOrThrow({ where: { id: b.itemId }, include: { order: { include: { items: true } } } })
      const { order } = item
      // Touching the bill first locks it, so a payment cannot slip in meanwhile.
      const lock = await tx.bill.updateMany({ where: { id: order.billId, status: { in: ['OPEN', 'PENDING_COLLECTION'] } }, data: { total: { increment: 0 } } })
      if (!lock.count || order.status === 'CANCELLED' || order.status === 'REJECTED') throw new HttpError(409, 'This item can no longer be cancelled')
      if (order.items.length === 1) await tx.order.update({ where: { id: order.id }, data: { status: 'CANCELLED', rejectedReason: b.reason } })
      else {
        await tx.orderItem.delete({ where: { id: item.id } })
        await tx.order.update({ where: { id: order.id }, data: { subtotal: { decrement: item.lineTotal } } })
      }
      await recomputeBill(tx, order.billId)
      warn = `❌ খাবার cancel: ${item.qty}× ${item.name}, ${formatBDT(item.lineTotal)}\nকারণ: ${b.reason}`
      await audit(tx, { staffId: me.id, action: 'ITEM_CANCELLED', entity: 'Bill', entityId: order.billId, details: { item: item.name, qty: item.qty, amount: item.lineTotal, reason: b.reason } })
    } else if (b.action === 'openShift') {
      await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext('shift'))`
      if (await tx.shift.count({ where: { closedAt: null } })) throw new HttpError(409, 'A shift is already open')
      await tx.shift.create({ data: { openedBy: me.name, openingCash: b.cash } })
    } else if (b.action === 'closeShift') {
      await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext('shift'))`
      const shift = await tx.shift.findFirst({ where: { closedAt: null } })
      if (!shift) throw new HttpError(409, 'No open shift')
      const paid = await tx.bill.findMany({ where: { status: 'PAID', paidAt: { gte: shift.openedAt } }, select: { payments: true, paymentMethod: true, total: true } })
      const cash = paid.flatMap(paymentParts).filter((p) => p.method === 'CASH').reduce((s, p) => s + p.amount, 0)
      const closed = await tx.shift.update({ where: { id: shift.id }, data: { closedAt: new Date(), closedBy: me.name, countedCash: b.cash, expectedCash: shift.openingCash + cash - ((await tx.expense.aggregate({ where: { fromDrawer: true, createdAt: { gte: shift.openedAt } }, _sum: { amount: true } }))._sum.amount ?? 0) } })
      const short = (closed.expectedCash ?? 0) - b.cash
      if (short > 0) warn = `⚠️ Shift closing-এ ক্যাশ কম: ${formatBDT(short)}`
    } else if (b.action === 'discount') {
      const bill = await tx.bill.findUniqueOrThrow({ where: { id: b.billId } })
      if (bill.status !== 'OPEN' && bill.status !== 'PENDING_COLLECTION') throw new HttpError(409, 'This bill can no longer be discounted')
      if (b.amount > 0 && !b.reason) throw new HttpError(400, 'Write the reason for the discount')
      if (b.amount >= bill.total + bill.discount) throw new HttpError(400, 'The discount must be less than the bill')
      await tx.bill.update({ where: { id: bill.id }, data: { discount: b.amount, discountReason: b.amount ? b.reason : null, discountBy: b.amount ? me.name : null } })
      await recomputeBill(tx, bill.id)
      // Big means at least ৳200 or 10% of the bill.
      if (b.amount >= 20_000 || (b.amount > 0 && b.amount * 10 >= bill.total + bill.discount)) warn = `🏷️ বড় discount: ${formatBDT(b.amount)}, Bill #${bill.billNumber}\nকারণ: ${b.reason}`
    } else if (b.action === 'merge') {
      if (b.sessionId === b.otherSessionId) throw new HttpError(400, 'Choose a different table')
      const open = { status: { not: 'CLOSED' as const } }
      const keep = await tx.tableSession.findFirst({ where: { id: b.sessionId, ...open }, include: { bill: true, table: true } })
      const other = await tx.tableSession.findFirst({ where: { id: b.otherSessionId, ...open }, include: { bill: true } })
      const ok = ['OPEN', 'PENDING_COLLECTION']
      if (!keep?.bill || !other?.bill || !ok.includes(keep.bill.status) || !ok.includes(other.bill.status)) throw new HttpError(409, 'Only two unpaid bills can be merged')
      const voided = await tx.bill.updateMany({ where: { id: other.bill.id, status: other.bill.status }, data: { status: 'VOID', discount: 0 } })
      if (!voided.count) throw new HttpError(409, 'Already updated')
      await tx.order.updateMany({ where: { billId: other.bill.id }, data: { billId: keep.bill.id, tableId: keep.tableId, tableNumber: keep.table.number } })
      await tx.bill.update({ where: { id: keep.bill.id }, data: { status: 'OPEN', paymentMethod: null, discount: keep.bill.discount + other.bill.discount,
        discountReason: [keep.bill.discountReason, other.bill.discountReason].filter(Boolean).join('; ') || null, discountBy: keep.bill.discountBy ?? other.bill.discountBy } })
      await tx.tableSession.update({ where: { id: keep.id }, data: { status: 'OPEN' } })
      await tx.tableSession.update({ where: { id: other.id }, data: { status: 'CLOSED', closedAt: new Date(), closedById: me.id, closeReason: 'MERGED' } })
      await tx.alert.updateMany({ where: { billId: other.bill.id, status: { not: 'RESOLVED' } }, data: { status: 'RESOLVED', resolvedAt: new Date(), resolvedById: me.id } })
      await recomputeBill(tx, keep.bill.id)
      await recomputeBill(tx, other.bill.id)
    } else if (b.action === 'free') {
      const s = await tx.tableSession.findUniqueOrThrow({ where: { id: b.sessionId }, include: { bill: true } })
      if (s.status === 'CLOSED') return
      if (s.bill && s.bill.status !== 'PAID') {
        // Only an empty bill may be dropped. The status/total filter guards against an order arriving right now.
        const r = await tx.bill.updateMany({ where: { id: s.bill.id, total: 0, status: { not: 'PAID' } }, data: { status: 'VOID' } })
        if (!r.count) throw new HttpError(409, 'This bill is not paid yet. Take payment first.')
      }
      await tx.tableSession.update({ where: { id: s.id }, data: { status: 'CLOSED', closedAt: new Date(), closedById: me.id, closeReason: 'FREED' } })
    } else {
      await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${`table:${b.tableId}`}))`
      const table = await tx.diningTable.findUnique({ where: { id: b.tableId } })
      if (!table?.active) throw new HttpError(404, 'Table not found')
      if (await tx.tableSession.count({ where: { tableId: table.id, status: { not: 'CLOSED' } } })) throw new HttpError(409, 'That table is not free')
      const s = await tx.tableSession.findUniqueOrThrow({ where: { id: b.sessionId }, include: { bill: true } })
      if (s.status === 'CLOSED') throw new HttpError(409, 'Already updated')
      await tx.tableSession.update({ where: { id: s.id }, data: { tableId: table.id } })
      if (s.bill) {
        await tx.bill.update({ where: { id: s.bill.id }, data: { tableNumber: table.number } })
        await tx.order.updateMany({ where: { billId: s.bill.id }, data: { tableId: table.id, tableNumber: table.number } })
      }
    }
    await audit(tx, { staffId: me.id, action: `CASHIER_${b.action.toUpperCase()}`, entity: 'Floor', entityId: 'sessionId' in b ? b.sessionId : 'billId' in b ? b.billId : b.action })
  })
  if (warn) await notifyOwner(`${warn}\nস্টাফ: ${me.name}`)
  await notifyOps('orders')
  return json({ ok: true })
})
