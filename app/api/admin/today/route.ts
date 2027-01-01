import { prisma } from '@/lib/db'
import { json, route } from '@/lib/http'
import { requireStaff } from '@/lib/staff-auth'

export const GET = route(async () => {
  await requireStaff('settings.manage')
  const today = new Date(Date.now() + 6 * 3600_000).toISOString().slice(0, 10)
  const since = new Date(`${today}T00:00:00+06:00`)
  const [bills, lines, tracked] = await Promise.all([
    prisma.bill.aggregate({ where: { status: 'PAID', paidAt: { gte: since } }, _sum: { total: true }, _count: true }),
    prisma.orderItem.findMany({ where: { order: { createdAt: { gte: since }, status: { notIn: ['REJECTED', 'CANCELLED'] } } }, select: { menuItemId: true, name: true, qty: true } }),
    prisma.menuItem.findMany({ where: { active: true, dailyStock: { gt: 0 } }, select: { id: true, name: true, dailyStock: true } }),
  ])
  const sold: Record<string, number> = {}
  const names: Record<string, number> = {}
  for (const l of lines) {
    names[l.name] = (names[l.name] ?? 0) + l.qty
    if (l.menuItemId) sold[l.menuItemId] = (sold[l.menuItemId] ?? 0) + l.qty
  }
  return json({
    total: bills._sum.total ?? 0, count: bills._count,
    top: Object.entries(names).sort((a, b) => b[1] - a[1]).slice(0, 3),
    low: tracked.map((i) => ({ name: i.name, left: Math.max(0, i.dailyStock - (sold[i.id] ?? 0)) })).filter((i) => i.left <= 5),
  })
})
