import { z } from 'zod'
import { prisma } from '@/lib/db'
import { HttpError, json, parseBody, route } from '@/lib/http'
import { requireStaff } from '@/lib/staff-auth'

export const GET = route(async () => {
  await requireStaff('reports.view')
  return json(await prisma.ingredient.findMany({ orderBy: { name: 'asc' } }))
})

const amount = z.number().min(0).max(1_000_000)
const schema = z.union([
  z.object({ name: z.string().trim().min(1).max(60), unit: z.string().trim().min(1).max(20), qty: amount, lowAt: amount }),
  z.object({ id: z.string().max(40), change: z.number().min(-1_000_000).max(1_000_000) }),
  z.object({ deleteId: z.string().max(40) }),
])

export const POST = route(async (req) => {
  await requireStaff('reports.view')
  const b = await parseBody(req, schema)
  if ('deleteId' in b) await prisma.ingredient.delete({ where: { id: b.deleteId } })
  else if ('change' in b) {
    const r = await prisma.ingredient.updateMany({ where: { id: b.id, qty: { gte: -b.change } }, data: { qty: { increment: b.change } } })
    if (!r.count) throw new HttpError(409, 'Not that much in stock')
  } else await prisma.ingredient.create({ data: b })
  return json({ ok: true })
})
