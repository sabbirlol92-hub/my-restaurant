import { z } from 'zod'
import { prisma } from '@/lib/db'
import { audit } from '@/lib/audit'
import { HttpError, json, parseBody, route } from '@/lib/http'
import { requireStaff } from '@/lib/staff-auth'

export const GET = route(async (req) => {
  await requireStaff('menu.manage')
  const menuItemId = new URL(req.url).searchParams.get('itemId') ?? ''
  return json(await prisma.modifierGroup.findMany({ where: { menuItemId }, orderBy: { sort: 'asc' }, include: { options: { orderBy: { sort: 'asc' } } } }))
})

const name = z.string().trim().min(1).max(60)
const schema = z.object({ itemId: z.string().max(40), groups: z.array(z.object({
  name, required: z.boolean(), maxSelect: z.number().int().min(1).max(20),
  options: z.array(z.object({ name, price: z.number().int().min(0).max(10_000_000) })).min(1).max(20),
})).max(10) })

export const POST = route(async (req) => {
  const b = await parseBody(req, schema)
  const me = await requireStaff('menu.manage')
  if (b.groups.some((g) => g.maxSelect > g.options.length)) throw new HttpError(400, 'Maximum choices is more than the number of options')
  // Past orders keep their own copy of add-ons, so the groups can be replaced safely.
  await prisma.$transaction(async (tx) => {
    await tx.modifierGroup.deleteMany({ where: { menuItemId: b.itemId } })
    for (const [sort, g] of b.groups.entries()) {
      await tx.modifierGroup.create({ data: { menuItemId: b.itemId, name: g.name, nameBn: g.name, minSelect: g.required ? 1 : 0, maxSelect: g.maxSelect, sort,
        options: { create: g.options.map((o, i) => ({ name: o.name, nameBn: o.name, price: o.price, sort: i })) } } })
    }
    await audit(tx, { staffId: me.id, action: 'ADDONS_SAVED', entity: 'MenuItem', entityId: b.itemId })
  })
  return json({ ok: true })
})
