import { z } from 'zod'
import { prisma } from '@/lib/db'
import { audit } from '@/lib/audit'
import { HttpError, json, parseBody, route } from '@/lib/http'
import { recomputeBill } from '@/lib/pricing'
import { notifyOps } from '@/lib/realtime-server'
import { can } from '@/lib/rbac'
import { requireStaff } from '@/lib/staff-auth'
import { releasePaidTables } from '@/lib/table-session'

export const GET = route(async () => {
  const viewer = await requireStaff('live.view')
  await releasePaidTables()
  const [alerts, tables, orders, payments] = await Promise.all([
    prisma.alert.findMany({ where: { status: { not: 'RESOLVED' }, type: { in: ['CALL_WAITER', 'CLEAN_TABLE', 'BILL_REQUEST', 'JOIN_REQUEST'] } }, orderBy: { createdAt: 'asc' } }),
    prisma.tableSession.findMany({ where: { status: { not: 'CLOSED' } }, select: { id: true, table: { select: { number: true } }, bill: { select: { total: true } } } }),
    prisma.order.findMany({ where: { status: { in: ['PLACED', 'ACCEPTED', 'READY'] } }, select: { id: true, orderNumber: true, status: true, mode: true, tableNumber: true } }),
    prisma.bill.findMany({ where: { status: 'PENDING_VERIFICATION' }, select: { id: true, billNumber: true, total: true, trxId: true } }),
  ])
  const map = await prisma.diningTable.findMany({ where: { active: true }, orderBy: { number: 'asc' }, select: { id: true, number: true, zone: true,
    sessions: { where: { status: { not: 'CLOSED' } }, orderBy: { startedAt: 'desc' }, take: 1, select: { id: true, startedAt: true, bill: { select: { status: true, total: true } } } } } })
  const autoAccept = (await prisma.settings.findUnique({ where: { id: 1 } }))?.autoAcceptDineIn ?? true
  return json({ map, alerts, tables, orders, payments: can(viewer.role, 'billing.verify') ? payments : [], autoAccept })
})

const schema = z.object({ action: z.enum(['resolve', 'approve', 'served', 'reject', 'rejectPayment', 'cashClose', 'release', 'accept', 'autoOn', 'autoOff']), id: z.string() })
const perm = { resolve: 'alerts.manage', approve: 'alerts.manage', served: 'alerts.manage', reject: 'orders.manage', rejectPayment: 'billing.verify', cashClose: 'billing.verify', release: 'tables.force_release', accept: 'orders.manage', autoOn: 'settings.manage', autoOff: 'settings.manage' } as const

export const POST = route(async (req) => {
  const { action, id } = await parseBody(req, schema)
  const me = await requireStaff(perm[action])
  const done = { status: 'RESOLVED' as const, resolvedAt: new Date(), resolvedById: me.id }
  await prisma.$transaction(async (tx) => {
    if (action === 'resolve') await tx.alert.update({ where: { id }, data: done })
    else if (action === 'accept') await tx.order.updateMany({ where: { id, status: 'PLACED' }, data: { status: 'ACCEPTED', acceptedAt: new Date() } })
    else if (action === 'autoOn' || action === 'autoOff') await tx.settings.update({ where: { id: 1 }, data: { autoAcceptDineIn: action === 'autoOn' } })
    else if (action === 'approve') {
      const a = await tx.alert.findUniqueOrThrow({ where: { id } })
      const j = await tx.joinRequest.findUniqueOrThrow({ where: { id: a.refId! } })
      await tx.tableSession.update({ where: { id: j.tableSessionId }, data: { deviceHashes: { push: j.deviceHash } } })
      await tx.joinRequest.update({ where: { id: j.id }, data: { status: 'APPROVED', decidedAt: new Date(), decidedById: me.id } })
      await tx.alert.update({ where: { id }, data: done })
    } else if (action === 'served') {
      await tx.order.updateMany({ where: { id, mode: 'DINE_IN', status: 'READY' }, data: { status: 'SERVED', completedAt: new Date() } })
    } else if (action === 'reject') {
      const o = await tx.order.findUniqueOrThrow({ where: { id }, include: { bill: true } })
      if (!['PLACED', 'ACCEPTED'].includes(o.status) || o.bill.status === 'PAID') throw new HttpError(409, 'This order can no longer be rejected')
      await tx.order.update({ where: { id }, data: { status: 'REJECTED', rejectedReason: 'Rejected by staff' } })
      await recomputeBill(tx, o.billId)
    } else if (action === 'rejectPayment') {
      const b = await tx.bill.findUniqueOrThrow({ where: { id } })
      if (b.status !== 'PENDING_VERIFICATION') throw new HttpError(409, 'Already updated')
      await tx.bill.update({ where: { id }, data: { status: 'OPEN', trxId: null, senderNumber: null } })
      if (b.tableSessionId) await tx.tableSession.update({ where: { id: b.tableSessionId }, data: { status: 'OPEN' } })
    } else {
      const s = await tx.tableSession.findUniqueOrThrow({ where: { id }, include: { bill: true } })
      if (s.bill && s.bill.status !== 'PAID') {
        const paid = action === 'cashClose' && s.bill.total > 0
        await tx.bill.update({ where: { id: s.bill.id }, data: paid ? { status: 'PAID', paymentMethod: 'CASH', trxId: null, paidAt: new Date(), verifiedById: me.id } : { status: 'VOID' } })
        if (!paid) await tx.order.updateMany({ where: { billId: s.bill.id, status: { in: ['PLACED', 'ACCEPTED', 'PREPARING', 'READY'] } }, data: { status: 'CANCELLED' } })
      }
      await tx.tableSession.update({ where: { id }, data: { status: 'CLOSED', closedAt: new Date(), closedById: me.id, closeReason: action } })
    }
    await audit(tx, { staffId: me.id, action: `FLOOR_${action.toUpperCase()}`, entity: 'Floor', entityId: id })
  })
  await notifyOps('orders')
  return json({ ok: true })
})
