import { prisma } from '@/lib/db'
import { json, route } from '@/lib/http'
import { requireStaff } from '@/lib/staff-auth'
import { paymentParts } from '@/lib/money'

export const GET = route(async (req) => {
  await requireStaff('reports.view')
  const q = new URL(req.url).searchParams.get('date') ?? ''
  const day = /^\d{4}-\d{2}-\d{2}$/.test(q) ? q : new Date(Date.now() + 6 * 3600_000).toISOString().slice(0, 10)
  const start = new Date(`${day}T00:00:00+06:00`)
  const range = { gte: start, lt: new Date(start.getTime() + 86400_000) }
  const [bills, costs, refunds, shifts, staff] = await Promise.all([
    prisma.bill.findMany({ where: { status: 'PAID', paidAt: range } }),
    prisma.expense.aggregate({ where: { createdAt: range, refund: false }, _sum: { amount: true } }),
    prisma.auditLog.findMany({ where: { action: 'BILL_REFUNDED', createdAt: range } }),
    prisma.shift.findMany({ where: { closedAt: range } }),
    prisma.staff.findMany({ select: { id: true, name: true } }),
  ])
  const methods: Record<string, number> = {}, people: Record<string, number> = {}
  let sales = 0, discount = 0
  for (const b of bills) {
    sales += b.total; discount += b.discount
    for (const p of paymentParts(b)) methods[p.method] = (methods[p.method] ?? 0) + p.amount
    const who = staff.find((s) => s.id === b.verifiedById)?.name ?? 'Unknown'
    people[who] = (people[who] ?? 0) + b.total
  }
  return json({ day, count: bills.length, sales, discount, cost: costs._sum.amount ?? 0, refund: refunds.reduce((s, r) => s + ((r.details as { total?: number })?.total ?? 0), 0), methods, people,
    drawer: shifts.reduce((s, x) => s + (x.countedCash ?? 0) - (x.expectedCash ?? 0), 0) })
})
