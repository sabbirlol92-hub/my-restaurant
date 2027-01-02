import { z } from 'zod'
import { audit } from '@/lib/audit'
import { prisma } from '@/lib/db'
import { json, parseBody, route } from '@/lib/http'
import { requireStaff } from '@/lib/staff-auth'

export const GET = route(async () => {
  await requireStaff('kds.use', 'orders.manage')
  return json(await prisma.menuItem.findMany({ where: { active: true }, orderBy: { name: 'asc' }, select: { id: true, name: true, inStock: true } }))
})

export const POST = route(async (req) => {
  const me = await requireStaff('kds.use', 'orders.manage')
  const b = await parseBody(req, z.object({ id: z.string().max(40), inStock: z.boolean() }))
  await prisma.menuItem.update({ where: { id: b.id }, data: { inStock: b.inStock } })
  await audit(prisma, { staffId: me.id, action: b.inStock ? 'ITEM_AVAILABLE' : 'ITEM_SOLD_OUT', entity: 'MenuItem', entityId: b.id })
  return json({ ok: true })
})
