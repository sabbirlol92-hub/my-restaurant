import { randomUUID } from 'node:crypto'
import { randomPin } from '@/lib/crypto'
import { z } from 'zod'
import { prisma } from '@/lib/db'
import { audit } from '@/lib/audit'
import { HttpError, json, parseBody, route } from '@/lib/http'
import { priceLines, recomputeBill } from '@/lib/pricing'
import { notifyOps } from '@/lib/realtime-server'
import { requireStaff } from '@/lib/staff-auth'
import { getSettings } from '@/lib/settings'
import { getLiveSession, touchSession } from '@/lib/table-session'

export const GET = route(async () => {
  await requireStaff('orders.manage')
  const [orders, settings, items, chats, rooms, tables, alerts, openBills] = await Promise.all([
    prisma.order.findMany({ where: { createdAt: { gte: new Date(Date.now() - 24 * 3600_000) } }, orderBy: { createdAt: 'desc' }, include: { items: true, bill: { select: { id: true, status: true, paymentMethod: true, total: true, customerName: true, customerPhone: true, deliveryNotes: true } } } }),
    prisma.settings.findUnique({ where: { id: 1 }, select: { vatPercent: true, serviceChargePercent: true, serviceChargeDineInOnly: true, acceptingOrders: true, restaurantName: true, address: true, phone: true, binNumber: true } }),
    prisma.menuItem.findMany({ where: { active: true, inStock: true, category: { active: true } }, orderBy: { name: 'asc' }, select: { id: true, name: true, price: true, imageUrl: true, category: { select: { imageUrl: true, name: true, sort: true } }, modifierGroups: { orderBy: { sort: 'asc' }, include: { options: { orderBy: { sort: 'asc' } } } } } }),
    prisma.chatThread.findMany({ orderBy: { lastMessageAt: 'desc' }, take: 30, include: { bill: { select: { tableNumber: true, billNumber: true } }, messages: { orderBy: { createdAt: 'desc' }, take: 20 } } }),
    prisma.diningTable.findMany({ where: { active: true, zone: { equals: 'Room', mode: 'insensitive' } }, orderBy: { number: 'asc' }, include: { sessions: { where: { status: { not: 'CLOSED' } }, include: { bill: { select: { total: true } } } } } }),
    prisma.diningTable.findMany({ where: { active: true }, orderBy: { number: 'asc' }, select: { id: true, number: true, zone: true } }),
    prisma.alert.findMany({ where: { status: { not: 'RESOLVED' }, type: { in: ['CALL_WAITER', 'CLEAN_TABLE', 'BILL_REQUEST', 'JOIN_REQUEST'] } }, orderBy: { createdAt: 'asc' }, select: { id: true, type: true, message: true, billId: true } }),
    prisma.bill.findMany({ where: { status: { in: ['OPEN', 'PENDING_COLLECTION', 'PENDING_VERIFICATION'] }, total: { gt: 0 } }, orderBy: { createdAt: 'desc' }, take: 60,
      select: { id: true, billNumber: true, mode: true, tableNumber: true, customerName: true, deliveryNotes: true, status: true, paymentMethod: true, trxId: true, senderNumber: true, subtotal: true, vat: true, serviceCharge: true, deliveryFee: true, total: true,
        orders: { where: { status: { notIn: ['REJECTED', 'CANCELLED'] } }, orderBy: { createdAt: 'asc' }, select: { items: { select: { id: true, name: true, qty: true, unitPrice: true, lineTotal: true, modifiers: true } } } } } }),
  ])
  const combos = await prisma.comboTemplate.findMany({ where: { active: true }, include: { steps: { orderBy: { sort: 'asc' }, include: { options: { where: { active: true }, orderBy: { sort: 'asc' } } } } } })
  return json({ combos, orders, accepting: settings?.acceptingOrders ?? true, restaurant: settings, items, chats, rooms, tables, alerts, openBills })
})

const id = z.string().max(40)
const lines = z.array(z.union([
  z.object({ itemId: id, qty: z.number().int().min(1).max(20), optionIds: z.array(id).max(20) }),
  z.object({ comboId: id, qty: z.number().int().min(1).max(10), selections: z.record(id, z.array(id).max(50)) }),
])).min(1).max(30)
const note = z.string().trim().max(300).optional()
const toCart = (l: z.infer<typeof lines>) => l.map((x) => 'comboId' in x ? { kind: 'combo' as const, ...x } : { kind: 'item' as const, menuItemId: x.itemId, qty: x.qty, optionIds: x.optionIds })
const key = z.string().uuid().optional()
const schema = z.discriminatedUnion('action', [
  z.object({ action: z.literal('status'), id, status: z.enum(['ACCEPTED', 'PREPARING', 'READY', 'SERVED', 'REJECTED']) }),
  z.object({ action: z.literal('paid'), id, method: z.enum(['CASH', 'BKASH', 'NAGAD', 'ROCKET']).optional(),
    split: z.object({ method: z.enum(['CASH', 'BKASH', 'NAGAD', 'ROCKET']), amount: z.number().int().positive() }).optional(), expected: z.number().int().optional() }),
  z.object({ action: z.literal('read'), id }),
  z.object({ action: z.literal('tableOrder'), key, tableId: id, lines, note, paid: z.boolean().optional(), method: z.enum(['CASH', 'BKASH', 'NAGAD', 'ROCKET']).optional(), expected: z.number().int().optional(), trxId: z.string().trim().max(40).optional() }),
  z.object({ action: z.literal('accepting'), value: z.boolean() }),
  z.object({ action: z.literal('reply'), id, body: z.string().trim().min(1).max(500) }),
  z.object({ action: z.literal('takeaway'), key, name: z.string().trim().max(80), method: z.enum(['CASH', 'BKASH', 'NAGAD', 'ROCKET']), paid: z.boolean(), trxId: z.string().trim().max(40).optional(), expected: z.number().int().optional(), lines, note }),
  z.object({ action: z.literal('manual'), source: z.enum(['Own website', 'Phone', 'Foodpanda', 'Pathao Food', 'Other']), ref: z.string().trim().max(40).optional(), name: z.string().trim().min(1).max(80), lines, note }),
])
const from = { ACCEPTED: 'PLACED', PREPARING: 'ACCEPTED', READY: 'PREPARING', SERVED: 'READY', REJECTED: 'PLACED' } as const
const perms = { status: 'orders.manage', manual: 'orders.manage', takeaway: 'orders.manage', tableOrder: 'orders.create', read: 'chat.manage', paid: 'billing.verify', accepting: 'settings.manage', reply: 'chat.manage' } as const

export const POST = route(async (req) => {
  const b = await parseBody(req, schema)
  const me = await requireStaff(perms[b.action])
  // An offline order may be sent twice; the second time returns the saved bill.
  if ((b.action === 'takeaway' || b.action === 'tableOrder') && b.key) {
    const old = await prisma.order.findUnique({ where: { idempotencyKey: b.key }, include: { bill: { include: { orders: { include: { items: true } } } } } })
    if (old) return json({ bill: old.bill })
  }
  if (b.action === 'accepting') await prisma.settings.update({ where: { id: 1 }, data: { acceptingOrders: b.value } })
  else if (b.action === 'reply') {
    await prisma.chatThread.update({ where: { id: b.id }, data: { lastMessageAt: new Date(), messages: { updateMany: { where: { sender: 'CUSTOMER', readAt: null }, data: { readAt: new Date() } }, create: { sender: 'STAFF', staffId: me.id, staffName: me.name, body: b.body } } } })
  } else if (b.action === 'read') {
    await prisma.chatMessage.updateMany({ where: { threadId: b.id, sender: 'CUSTOMER', readAt: null }, data: { readAt: new Date() } })
  } else if (b.action === 'takeaway') {
    if (b.paid) await requireStaff('billing.verify')
    const priced = await priceLines(toCart(b.lines))
    const bill = await prisma.$transaction(async (tx) => {
      const created = await tx.bill.create({ data: { mode: 'PICKUP', status: b.paid ? 'PAID' : 'PENDING_COLLECTION', paymentMethod: b.method, trxId: b.trxId || null, customerName: b.name || 'Takeaway', deliveryNotes: 'Takeaway', ...(b.paid ? { paidAt: new Date(), verifiedById: me.id } : {}) } })
      await tx.order.create({ data: { billId: created.id, mode: 'PICKUP', status: 'ACCEPTED', createdBy: me.name, acceptedAt: new Date(), subtotal: priced.subtotal, note: b.note || null, idempotencyKey: b.key ?? randomUUID(), items: { create: priced.lines } } })
      const total = await recomputeBill(tx, created.id)
      if (b.paid && b.expected !== undefined && total.total !== b.expected) throw new HttpError(409, 'The total changed. Please check the order again.')
      if (b.paid) await audit(tx, { staffId: me.id, action: 'PAYMENT_APPROVED', entity: 'Bill', entityId: created.id, details: { total: total.total, method: b.method } })
      return tx.bill.findUniqueOrThrow({ where: { id: created.id }, include: { orders: { include: { items: true } } } })
    })
    await notifyOps('orders', { sound: true })
    return json({ bill })
  } else if (b.action === 'manual') {
    const priced = await priceLines(toCart(b.lines))
    await prisma.$transaction(async (tx) => {
      const bill = await tx.bill.create({ data: { mode: 'PICKUP', status: 'PENDING_COLLECTION', paymentMethod: 'CASH', customerName: b.name, deliveryNotes: b.ref ? `${b.source} #${b.ref}` : b.source } })
      await tx.order.create({ data: { billId: bill.id, mode: 'PICKUP', status: 'ACCEPTED', createdBy: me.name, acceptedAt: new Date(), subtotal: priced.subtotal, note: b.note || null, idempotencyKey: randomUUID(), items: { create: priced.lines } } })
      await recomputeBill(tx, bill.id)
    })
  } else if (b.action === 'tableOrder') {
    if (b.paid) await requireStaff('billing.verify')
    const priced = await priceLines(toCart(b.lines))
    const table = await prisma.diningTable.findUnique({ where: { id: b.tableId } })
    if (!table?.active) throw new HttpError(404, 'Table not found')
    await getLiveSession(table.id) // closes an expired, empty session first
    const settings = await getSettings()
    const sessionId = await prisma.$transaction(async (tx) => {
      await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${`table:${table.id}`}))`
      let session = await tx.tableSession.findFirst({ where: { tableId: table.id, status: { not: 'CLOSED' } }, include: { bill: true } })
      if (session?.bill?.status === 'PAID') {
        await tx.tableSession.update({ where: { id: session.id }, data: { status: 'CLOSED', closedAt: new Date(), closedById: me.id, closeReason: 'PAID' } })
        session = await tx.tableSession.create({
          data: { tableId: table.id, primaryDeviceHash: session.primaryDeviceHash, deviceHashes: session.deviceHashes, sessionPin: session.sessionPin, startedAt: session.startedAt, expiresAt: new Date(Date.now() + settings.sessionInactivityMinutes * 60_000), bill: { create: { mode: 'DINE_IN', tableNumber: table.number } } },
          include: { bill: true },
        })
      } else if (session?.bill?.status === 'PENDING_COLLECTION') {
        await tx.bill.update({ where: { id: session.bill.id }, data: { status: 'OPEN', paymentMethod: null } })
        await tx.tableSession.update({ where: { id: session.id }, data: { status: 'OPEN' } })
        session = { ...session, status: 'OPEN', bill: { ...session.bill, status: 'OPEN' } }
      }
      if (!session) {
        // 'staff' marks a session with no guest yet; the first phone to scan takes it over.
        session = await tx.tableSession.create({
          data: { tableId: table.id, primaryDeviceHash: 'staff', deviceHashes: [], sessionPin: randomPin(), expiresAt: new Date(Date.now() + settings.sessionInactivityMinutes * 60_000), bill: { create: { mode: 'DINE_IN', tableNumber: table.number } } },
          include: { bill: true },
        })
      }
      if (session.status !== 'OPEN' || session.bill?.status !== 'OPEN') throw new HttpError(409, 'A wallet payment is waiting. Confirm or reject it before adding food.')
      await tx.order.create({ data: { billId: session.bill.id, mode: 'DINE_IN', tableId: table.id, tableNumber: table.number, status: 'ACCEPTED', createdBy: me.name, acceptedAt: new Date(), subtotal: priced.subtotal, note: b.note || null, idempotencyKey: b.key ?? randomUUID(), items: { create: priced.lines } } })
      const total = await recomputeBill(tx, session.bill.id)
      if (b.paid) {
        // Paying covers the whole table bill; a changed total rolls the order back.
        if (b.expected !== undefined && total.total !== b.expected) throw new HttpError(409, 'The total changed. Please check the bill again.')
        const method = b.method ?? 'CASH'
        await tx.bill.update({ where: { id: total.id }, data: { status: 'PAID', paidAt: new Date(), verifiedById: me.id, paymentMethod: method, trxId: b.trxId || null } })
        await tx.alert.updateMany({ where: { billId: total.id, status: { not: 'RESOLVED' } }, data: { status: 'RESOLVED', resolvedAt: new Date(), resolvedById: me.id } })
        await audit(tx, { staffId: me.id, action: 'PAYMENT_APPROVED', entity: 'Bill', entityId: total.id, details: { total: total.total, method } })
      }
      return session.id
    })
    await touchSession(sessionId)
    const bill = await prisma.bill.findFirst({ where: { tableSessionId: sessionId }, include: { orders: { where: { status: { notIn: ['REJECTED', 'CANCELLED'] } }, include: { items: true } } } })
    await notifyOps('orders', { sound: true })
    return json({ bill })
  } else if (b.action === 'status') {
    await prisma.$transaction(async (tx) => {
      const r = await tx.order.updateMany({ where: { id: b.id, status: from[b.status] }, data: { status: b.status, ...(b.status === 'READY' ? { readyAt: new Date() } : {}) } })
      if (!r.count) throw new HttpError(409, 'Already updated')
      const o = await tx.order.findUniqueOrThrow({ where: { id: b.id } })
      if (b.status === 'REJECTED') {
        const bill = await tx.bill.findUniqueOrThrow({ where: { id: o.billId } })
        if (bill.status === 'PAID') throw new HttpError(409, 'This bill is already paid')
        await recomputeBill(tx, o.billId)
      }
    })
  } else {
    await prisma.$transaction(async (tx) => {
      const r = await tx.bill.updateMany({ where: { id: b.id, status: { in: ['OPEN', 'PENDING_COLLECTION', 'PENDING_VERIFICATION'] } }, data: { status: 'PAID', paidAt: new Date(), verifiedById: me.id, ...(b.method ? { paymentMethod: b.method } : {}) } })
      if (!r.count) throw new HttpError(409, 'Already updated')
      let bill = await tx.bill.findUniqueOrThrow({ where: { id: b.id } })
      // The cashier confirmed a figure; refuse if an order or discount changed it meanwhile.
      if (b.expected !== undefined && bill.total !== b.expected) throw new HttpError(409, 'The total changed. Please check the bill again.')
      if (b.split) {
        if (!b.method || b.split.method === b.method || b.split.amount >= bill.total) throw new HttpError(400, 'Check the split amounts')
        bill = await tx.bill.update({ where: { id: bill.id }, data: { payments: [{ method: b.method, amount: bill.total - b.split.amount }, b.split] } })
      }
      await audit(tx, { staffId: me.id, action: 'PAYMENT_APPROVED', entity: 'Bill', entityId: bill.id, details: { total: bill.total, method: bill.paymentMethod } })
      await tx.alert.updateMany({ where: { billId: bill.id, status: { not: 'RESOLVED' } }, data: { status: 'RESOLVED', resolvedAt: new Date(), resolvedById: me.id } })
    })
  }
  await notifyOps('orders', { sound: b.action === 'manual' })
  return json({ ok: true })
})
