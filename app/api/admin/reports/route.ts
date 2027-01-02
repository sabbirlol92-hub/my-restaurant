import { z } from 'zod'
import { prisma } from '@/lib/db'
import { HttpError, json, route } from '@/lib/http'
import { paymentParts } from '@/lib/money'
import { requireStaff } from '@/lib/staff-auth'

const day = z.string().regex(/^\d{4}-\d{2}-\d{2}$/)
/** Bangladesh has no daylight saving, so a fixed +06:00 offset is safe. */
const dhakaDay = (d: Date) => new Date(d.getTime() + 6 * 3600_000).toISOString().slice(0, 10)

export const GET = route(async (req) => {
  await requireStaff('reports.view')
  const q = new URL(req.url).searchParams
  const parsed = z.object({ from: day, to: day }).safeParse({ from: q.get('from'), to: q.get('to') })
  if (!parsed.success) throw new HttpError(400, 'Choose both dates')
  const start = new Date(`${parsed.data.from}T00:00:00+06:00`)
  const end = new Date(new Date(`${parsed.data.to}T00:00:00+06:00`).getTime() + 24 * 3600_000)
  if (!(start < end)) throw new HttpError(400, 'The start date must be before the end date')

  // A sale is a bill that has been paid, counted on the day the money was received.
  const bills = await prisma.bill.findMany({
    where: { status: 'PAID', paidAt: { gte: start, lt: end } },
    orderBy: { paidAt: 'asc' },
    select: { id: true, billNumber: true, mode: true, tableNumber: true, paymentMethod: true, subtotal: true, vat: true, serviceCharge: true, deliveryFee: true, total: true, paidAt: true, payments: true, discount: true, discountReason: true, discountBy: true,
      orders: { where: { status: { notIn: ['REJECTED', 'CANCELLED'] } }, select: { items: { select: { name: true, qty: true, lineTotal: true } } } } },
  })

  const sums = { count: bills.length, total: 0, subtotal: 0, vat: 0, serviceCharge: 0, deliveryFee: 0 }
  const days: Record<string, number> = {}
  const methods: Record<string, number> = {}
  const modes: Record<string, number> = {}
  const items: Record<string, { qty: number; amount: number }> = {}
  const add = (map: Record<string, number>, key: string, value: number) => { map[key] = (map[key] ?? 0) + value }
  for (const b of bills) {
    for (const k of ['total', 'subtotal', 'vat', 'serviceCharge', 'deliveryFee'] as const) sums[k] += b[k]
    add(days, dhakaDay(b.paidAt!), b.total)
    for (const p of paymentParts(b)) add(methods, p.method, p.amount)
    add(modes, b.mode, b.total)
    for (const o of b.orders) for (const i of o.items) {
      const row = (items[i.name] ??= { qty: 0, amount: 0 })
      row.qty += i.qty
      row.amount += i.lineTotal
    }
  }
  const shifts = await prisma.shift.findMany({ where: { openedAt: { gte: start, lt: end } }, orderBy: { openedAt: 'desc' } })
  return json({
    shifts, sums, days, methods, modes,
    items: Object.entries(items).map(([name, v]) => ({ name, ...v })).sort((a, b) => b.qty - a.qty),
    bills: bills.map(({ orders: _, payments, ...b }) => ({ ...b, paymentMethod: paymentParts({ ...b, payments }).map((p) => p.method).join(' + ') })),
  })
})
