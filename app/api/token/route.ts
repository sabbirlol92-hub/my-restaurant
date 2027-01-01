import { prisma } from '@/lib/db'
import { json, route } from '@/lib/http'

export const dynamic = 'force-dynamic'

// Public screen: token numbers only, no names or amounts.
export const GET = route(async () => {
  const orders = await prisma.order.findMany({
    where: { mode: 'PICKUP', status: { in: ['ACCEPTED', 'PREPARING', 'READY'] }, createdAt: { gte: new Date(Date.now() - 6 * 3600_000) } },
    orderBy: { createdAt: 'asc' }, select: { status: true, bill: { select: { billNumber: true } } },
  })
  const pick = (ready: boolean) => orders.filter((o) => (o.status === 'READY') === ready).map((o) => o.bill.billNumber)
  return json({ cooking: pick(false), ready: pick(true) })
})
