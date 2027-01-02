import { prisma } from '@/lib/db'
import { json, route } from '@/lib/http'
import { requireStaff } from '@/lib/staff-auth'

export const GET = route(async () => {
  await requireStaff('reports.view')
  const since = new Date(Date.now() - 30 * 86400_000)
  const [orders, ratings] = await Promise.all([
    prisma.order.findMany({ where: { createdAt: { gte: since }, status: { notIn: ['REJECTED', 'CANCELLED'] } }, select: { createdAt: true, readyAt: true, items: { select: { name: true } } } }),
    prisma.rating.findMany({ where: { createdAt: { gte: since } }, orderBy: { createdAt: 'desc' } }),
  ])
  const hours: Record<number, number> = {}, times: Record<string, [number, number]> = {}
  for (const o of orders) {
    const h = new Date(o.createdAt.getTime() + 6 * 3600_000).getUTCHours()
    hours[h] = (hours[h] ?? 0) + 1
    if (!o.readyAt) continue
    const min = (o.readyAt.getTime() - o.createdAt.getTime()) / 60000
    for (const name of new Set(o.items.map((i) => i.name))) { const t = (times[name] ??= [0, 0]); t[0] += min; t[1] += 1 }
  }
  return json({
    hours: Object.entries(hours).sort((a, b) => b[1] - a[1]).slice(0, 5),
    slow: Object.entries(times).map(([name, [sum, n]]) => ({ name, min: Math.round(sum / n), n })).sort((a, b) => b.min - a.min).slice(0, 10),
    average: ratings.length ? ratings.reduce((s, r) => s + r.stars, 0) / ratings.length : 0,
    count: ratings.length, ratings: ratings.slice(0, 20),
  })
})
