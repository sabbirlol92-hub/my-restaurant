import { z } from 'zod'
import { prisma } from '@/lib/db'
import { audit } from '@/lib/audit'
import { json, parseBody, route } from '@/lib/http'
import { profit } from '@/lib/profit'
import { requireStaff } from '@/lib/staff-auth'

export const GET = route(async () => {
  await requireStaff('reports.view')
  const month = new Date(Date.now() + 6 * 3600_000).toISOString().slice(0, 7)
  const start = new Date(`${month}-01T00:00:00+06:00`)
  const list = await prisma.expense.findMany({ where: { createdAt: { gte: start }, refund: false }, orderBy: { createdAt: 'desc' } })
  return json({ list, ...(await profit(start, new Date(Date.now() + 60_000))) })
})

const schema = z.union([
  z.object({ item: z.string().trim().min(1).max(80), quantity: z.string().trim().max(40), amount: z.number().int().positive().max(100_000_000) }),
  z.object({ deleteId: z.string().max(40) }),
])

export const POST = route(async (req) => {
  const me = await requireStaff('reports.view')
  const b = await parseBody(req, schema)
  await prisma.$transaction(async (tx) => {
    const row = 'deleteId' in b ? await tx.expense.delete({ where: { id: b.deleteId } }) : await tx.expense.create({ data: { ...b, createdBy: me.name } })
    await audit(tx, { staffId: me.id, action: 'deleteId' in b ? 'EXPENSE_DELETED' : 'EXPENSE_ADDED', entity: 'Expense', entityId: row.id, details: { item: row.item, amount: row.amount } })
  })
  return json({ ok: true })
})
