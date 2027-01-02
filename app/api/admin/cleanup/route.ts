import { z } from 'zod'
import { prisma } from '@/lib/db'
import { audit } from '@/lib/audit'
import { HttpError, json, route } from '@/lib/http'
import { requireStaff } from '@/lib/staff-auth'

const schema = z.object({ before: z.string().regex(/^\d{4}-\d{2}-\d{2}$/), confirm: z.string().optional() })

export const POST = route(async (req) => {
  const me = await requireStaff('settings.manage')
  const parsed = schema.safeParse(await req.json())
  if (!parsed.success) throw new HttpError(400, 'Choose a date')
  const before = new Date(`${parsed.data.before}T00:00:00+06:00`)
  if (!(before.getTime() <= Date.now() - 30 * 86400000)) throw new HttpError(400, 'Choose a date at least 30 days ago')
  // Only finished bills. Open and unpaid bills are never deleted.
  const bills = await prisma.bill.findMany({ where: { createdAt: { lt: before }, status: { in: ['PAID', 'REFUNDED', 'VOID'] } }, select: { id: true } })
  if (parsed.data.confirm !== 'DELETE') return json({ count: bills.length, deleted: false })
  const ids = bills.map((b) => b.id)
  await prisma.$transaction([
    prisma.rating.deleteMany({ where: { billId: { in: ids } } }),
    prisma.bill.deleteMany({ where: { id: { in: ids } } }),
  ])
  await audit(prisma, { staffId: me.id, action: 'ORDERS_CLEANUP', entity: 'Bill', entityId: parsed.data.before, details: { count: ids.length } })
  return json({ count: ids.length, deleted: true })
})
