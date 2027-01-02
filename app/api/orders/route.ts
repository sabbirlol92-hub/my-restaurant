import { Prisma } from '@prisma/client'
import { z } from 'zod'
import { prisma } from '@/lib/db'
import { deriveBillKey, sha256 } from '@/lib/crypto'
import { getDeviceHash } from '@/lib/device'
import { HttpError, clientIp, json, parseBody, route } from '@/lib/http'
import { cartLineSchema, priceLines, recomputeBill } from '@/lib/pricing'
import { rateLimit } from '@/lib/rate-limit'
import { notifyOps } from '@/lib/realtime-server'
import { getSettings } from '@/lib/settings'
import { requireSessionMember, touchSession } from '@/lib/table-session'

const phoneRe = /^01[3-9]\d{8}$/

const schema = z.object({
  mode: z.enum(['DINE_IN', 'DELIVERY', 'PICKUP']),
  idempotencyKey: z.string().uuid(),
  lines: z.array(cartLineSchema).min(1).max(30),
  note: z.string().trim().max(300).optional(),
  dineIn: z.object({ tableId: z.string().min(1).max(40), token: z.string().min(1).max(64) }).optional(),
  customer: z
    .object({
      name: z.string().trim().min(2, 'Please enter your name').max(80),
      phone: z.string().trim().transform((p) => p.replace(/^(\+?88)/, '').replace(/[\s-]/g, '')).pipe(z.string().regex(phoneRe, 'Enter a valid Bangladeshi mobile number (01XXXXXXXXX)')),
      address: z.string().trim().max(300).optional(),
      zoneId: z.string().max(40).optional(),
      notes: z.string().trim().max(300).optional(),
      pickupTime: z.string().datetime().optional(),
    })
    .optional(),
  paymentMethod: z.enum(['CASH', 'BKASH', 'NAGAD', 'ROCKET']).optional(),
})

export const POST = route(async (req) => {
  const body = await parseBody(req, schema)

  const existing = await prisma.order.findUnique({ where: { idempotencyKey: body.idempotencyKey }, include: { bill: true } })
  if (existing) return replay(existing.bill.id, existing.id, existing.bill.mode, body.idempotencyKey)

  // Every guest on the restaurant Wi-Fi shares one IP, so table orders get a much higher limit.
  await rateLimit(`orders-ip:${body.mode === 'DINE_IN' ? 'table:' : ''}${clientIp(req)}`, body.mode === 'DINE_IN' ? 200 : 12, 600)
  const priced = await priceLines(body.lines)
  const settings = await getSettings()
  if (!(await prisma.settings.findUnique({ where: { id: 1 }, select: { acceptingOrders: true } }))?.acceptingOrders) {
    throw new HttpError(409, 'We are not taking orders right now. Please ask staff.', 'CLOSED')
  }

  // Delivery and pickup can be switched off by the admin. Table (QR) orders are not affected.
  if (body.mode !== 'DINE_IN' && !settings.onlineOrderingEnabled) {
    throw new HttpError(409, 'Online ordering is closed right now.', 'ONLINE_CLOSED')
  }

  try {
    if (body.mode === 'DINE_IN') {
      if (!body.dineIn) throw new HttpError(400, 'Table details missing')
      const device = await getDeviceHash()
      const { table, session } = await requireSessionMember(body.dineIn.tableId, body.dineIn.token, device)
      await rateLimit(`orders-device:${device}`, 10, 600)
      if (session.status !== 'OPEN' || !session.bill || session.bill.status !== 'OPEN') {
        throw new HttpError(409, 'The bill for this table has been requested. Please ask staff to add items.', 'BILL_LOCKED')
      }
      const billId = session.bill.id
      const order = await prisma.$transaction(async (tx) => {
        const o = await tx.order.create({
          data: {
            billId, mode: 'DINE_IN', tableId: table.id, tableNumber: table.number,
            subtotal: priced.subtotal, idempotencyKey: body.idempotencyKey, note: body.note,
            status: settings.autoAcceptDineIn ? 'ACCEPTED' : 'PLACED',
            acceptedAt: settings.autoAcceptDineIn ? new Date() : null,
            items: { create: priced.lines.map(({ menuItemId, comboTemplateId, name, nameBn, qty, unitPrice, lineTotal, modifiers, notes, station }) => ({ menuItemId, comboTemplateId, name, nameBn, qty, unitPrice, lineTotal, modifiers, notes, station })) },
          },
        })
        await recomputeBill(tx, billId)
        return o
      })
      await touchSession(session.id)
      await notifyOps('orders', { billId, sound: true })
      return json({ billId, orderId: order.id, mode: 'DINE_IN' }, { status: 201 })
    }

    const c = body.customer
    if (!c) throw new HttpError(400, 'Please enter your contact details')
    const method = body.paymentMethod ?? 'CASH'
    if (method === 'CASH' && !settings.cashEnabled) throw new HttpError(400, 'Cash payment is not available right now')
    if (method === 'BKASH' && !(settings.bkashEnabled && settings.bkashNumber)) throw new HttpError(400, 'bKash is not available')
    if (method === 'NAGAD' && !(settings.nagadEnabled && settings.nagadNumber)) throw new HttpError(400, 'Nagad is not available')
    if (method === 'ROCKET' && !(settings.rocketEnabled && settings.rocketNumber)) throw new HttpError(400, 'Rocket is not available')

    let zoneId: string | null = null
    let pickupTime: Date | null = null
    if (body.mode === 'DELIVERY') {
      if (!c.address || c.address.length < 10) throw new HttpError(400, 'Please enter your full delivery address')
      const zone = c.zoneId ? await prisma.deliveryZone.findUnique({ where: { id: c.zoneId } }) : null
      if (!zone || !zone.active) throw new HttpError(400, 'Please choose a delivery area')
      zoneId = zone.id
    } else {
      if (!c.pickupTime) throw new HttpError(400, 'Please choose a pickup time')
      pickupTime = new Date(c.pickupTime)
      const diff = pickupTime.getTime() - Date.now()
      if (diff < 10 * 60_000 || diff > 24 * 3600_000) throw new HttpError(400, 'Pickup time must be between 10 minutes and 24 hours from now')
    }

    // Phone-level abuse controls, strictest for cash-on-delivery.
    await rateLimit(`orders-phone:${c.phone}`, 6, 3600)
    const dayAgo = new Date(Date.now() - 24 * 3600_000)
    const [openCount, dayCount] = await Promise.all([
      prisma.bill.count({ where: { customerPhone: c.phone, status: { in: ['OPEN', 'PENDING_COLLECTION', 'PENDING_VERIFICATION'] }, createdAt: { gte: dayAgo } } }),
      prisma.bill.count({ where: { customerPhone: c.phone, createdAt: { gte: dayAgo } } }),
    ])
    if (method === 'CASH' && openCount >= settings.codMaxOpenOrdersPerPhone) {
      throw new HttpError(429, 'You already have unpaid orders. Please complete them or pay by mobile wallet.', 'COD_LIMIT')
    }
    if (dayCount >= settings.codMaxOrdersPerPhoneDay) throw new HttpError(429, 'Daily order limit reached for this number. Please call the restaurant.', 'PHONE_DAY_LIMIT')

    const key = deriveBillKey(body.idempotencyKey)
    const { bill, order } = await prisma.$transaction(async (tx) => {
      const b = await tx.bill.create({
        data: {
          mode: body.mode, customerName: c.name, customerPhone: c.phone, address: c.address ?? null, zoneId,
          deliveryNotes: c.notes ?? null, pickupTime, paymentMethod: method,
          status: method === 'CASH' ? 'PENDING_COLLECTION' : 'OPEN',
          accessKeyHash: sha256(`bill:${key}`),
        },
      })
      const o = await tx.order.create({
        data: {
          billId: b.id, mode: body.mode, subtotal: priced.subtotal, idempotencyKey: body.idempotencyKey, note: body.note,
          items: { create: priced.lines.map(({ menuItemId, comboTemplateId, name, nameBn, qty, unitPrice, lineTotal, modifiers, notes, station }) => ({ menuItemId, comboTemplateId, name, nameBn, qty, unitPrice, lineTotal, modifiers, notes, station })) },
        },
      })
      await recomputeBill(tx, b.id)
      await tx.alert.create({
        data: { type: 'NEW_ONLINE_ORDER', billId: b.id, refId: o.id, message: `New ${body.mode === 'DELIVERY' ? 'delivery' : 'pickup'} order #${o.orderNumber} from ${c.name}` },
      })
      return { bill: b, order: o }
    })
    await notifyOps('orders', { billId: bill.id, sound: true })
    return json({ billId: bill.id, orderId: order.id, mode: body.mode, key }, { status: 201 })
  } catch (e) {
    if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === 'P2002') {
      const o = await prisma.order.findUnique({ where: { idempotencyKey: body.idempotencyKey }, include: { bill: true } })
      if (o) return replay(o.bill.id, o.id, o.bill.mode, body.idempotencyKey)
    }
    throw e
  }
})

function replay(billId: string, orderId: string, mode: string, idem: string) {
  return json({ billId, orderId, mode, key: mode === 'DINE_IN' ? undefined : deriveBillKey(idem), replayed: true })
}
