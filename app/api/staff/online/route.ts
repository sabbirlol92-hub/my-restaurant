import { z } from 'zod'
import { prisma } from '@/lib/db'
import { HttpError, json, parseBody, route } from '@/lib/http'
import { notifyOps } from '@/lib/realtime-server'
import { requireStaff } from '@/lib/staff-auth'

export const GET = route(async () => {
  const me = await requireStaff('orders.manage', 'dispatch.update')
  return json(await prisma.order.findMany({
    where: { mode: { not: 'DINE_IN' }, ...(me.role === 'RIDER' ? { bill: { OR: [{ deliveryNotes: null }, { deliveryNotes: { not: 'Takeaway' } }] } } : {}), status: { in: ['PLACED', 'ACCEPTED', 'PREPARING', 'READY', 'OUT_FOR_DELIVERY', 'READY_FOR_PICKUP'] } },
    orderBy: { createdAt: 'asc' },
    include: { items: true, bill: { select: { customerName: true, customerPhone: true, address: true, total: true, status: true, paymentMethod: true } } },
  }))
})

export const POST = route(async (req) => {
  await requireStaff('orders.manage', 'dispatch.update')
  const { id } = await parseBody(req, z.object({ id: z.string() }))
  const o = await prisma.order.findUniqueOrThrow({ where: { id } })
  const next = o.status === 'READY' ? (o.mode === 'DELIVERY' ? 'OUT_FOR_DELIVERY' : 'READY_FOR_PICKUP')
    : o.status === 'OUT_FOR_DELIVERY' || o.status === 'READY_FOR_PICKUP' ? 'COMPLETED' : null
  if (!next || o.mode === 'DINE_IN') throw new HttpError(409, 'Wait until the kitchen marks it ready')
  await prisma.order.updateMany({ where: { id, status: o.status }, data: { status: next } })
  await notifyOps('orders', { billId: o.billId })
  return json({ ok: true })
})
