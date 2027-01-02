import { z } from 'zod'
import { prisma } from '@/lib/db'
import { getDeviceHash } from '@/lib/device'
import { HttpError, json, parseBody, route } from '@/lib/http'
import { recomputeBill } from '@/lib/pricing'
import { notifyOps } from '@/lib/realtime-server'
import { requireSessionMember } from '@/lib/table-session'

export const POST = route(async (req) => {
  const b = await parseBody(req, z.object({ tableId: z.string(), token: z.string(), orderId: z.string() }))
  const { session } = await requireSessionMember(b.tableId, b.token, await getDeviceHash())
  const billId = session.bill?.id
  if (!billId || session.status !== 'OPEN' || session.bill?.status !== 'OPEN') throw new HttpError(409, 'Please ask staff')
  await prisma.$transaction(async (tx) => {
    const r = await tx.order.updateMany({ where: { id: b.orderId, billId, status: { in: ['PLACED', 'ACCEPTED'] } }, data: { status: 'CANCELLED' } })
    if (!r.count) throw new HttpError(409, 'The kitchen has already started this order')
    await recomputeBill(tx, billId)
  })
  await notifyOps('orders', { billId })
  return json({ ok: true })
})
