import { prisma } from '@/lib/db'
import { json, route } from '@/lib/http'
import { requireStaff } from '@/lib/staff-auth'

export const GET = route(async (req) => {
  await requireStaff('reports.view')
  const q = new URL(req.url).searchParams.get('date') ?? ''
  const day = /^\d{4}-\d{2}-\d{2}$/.test(q) ? q : new Date(Date.now() + 6 * 3600_000).toISOString().slice(0, 10)
  const start = new Date(`${day}T00:00:00+06:00`)
  const orders = await prisma.order.findMany({ where: { createdAt: { gte: start, lt: new Date(start.getTime() + 86400_000) } }, orderBy: { createdAt: 'desc' }, include: { items: true, bill: true } })
  const staff = new Map((await prisma.staff.findMany({ select: { id: true, name: true } })).map((s) => [s.id, s.name]))
  return json(orders.map((o) => ({
    id: o.id, no: o.orderNumber, at: o.createdAt, status: o.status, reason: o.rejectedReason, amount: o.subtotal,
    by: o.createdBy ?? (o.mode === 'DINE_IN' ? 'Guest (QR)' : 'Online / old record'),
    where: o.tableNumber ? `Table ${o.tableNumber}` : `${o.bill.deliveryNotes ?? o.mode} · ${o.bill.customerName ?? ''}`,
    items: o.items.map((i) => `${i.qty}× ${[i.name, ...(i.modifiers as { name: string }[]).map((m) => m.name)].join(', ')}`),
    bill: { no: o.bill.billNumber, total: o.bill.total, status: o.bill.status, method: o.bill.paymentMethod, trxId: o.bill.trxId, paidAt: o.bill.paidAt, receivedBy: staff.get(o.bill.verifiedById ?? '') ?? null },
  })))
})
