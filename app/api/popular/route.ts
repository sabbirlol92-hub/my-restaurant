import { prisma } from '@/lib/db'
import { json, route } from '@/lib/http'

export const GET = route(async () => {
  const sold = await prisma.orderItem.groupBy({ by: ['menuItemId'], where: { menuItemId: { not: null }, order: { createdAt: { gte: new Date(Date.now() - 30 * 86400_000) }, status: { notIn: ['REJECTED', 'CANCELLED'] } } }, _sum: { qty: true }, orderBy: { _sum: { qty: 'desc' } }, take: 8 })
  return json(sold.map((s) => s.menuItemId))
})
