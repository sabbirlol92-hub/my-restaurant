import bcrypt from 'bcryptjs'
import { z } from 'zod'
import { prisma } from '@/lib/db'
import { audit } from '@/lib/audit'
import { HttpError, json, parseBody, route } from '@/lib/http'
import { can, canManageRole } from '@/lib/rbac'
import { requireStaff } from '@/lib/staff-auth'

export const GET = route(async () => {
  const me = await requireStaff('menu.manage', 'settings.manage', 'staff.manage')
  return json({
    staff: can(me.role, 'staff.manage') ? await prisma.staff.findMany({ orderBy: { createdAt: 'asc' }, select: { id: true, name: true, email: true, role: true, active: true } }) : [],
    categories: await prisma.category.findMany({ orderBy: { sort: 'asc' }, include: { items: { orderBy: { sort: 'asc' } } } }),
    combos: can(me.role, 'menu.manage') ? await prisma.comboTemplate.findMany({ orderBy: { createdAt: 'asc' }, include: { steps: { orderBy: { sort: 'asc' }, include: { options: { orderBy: { sort: 'asc' } } } } } }) : [],
    settings: await prisma.settings.findUnique({ where: { id: 1 } }),
  })
})

const name = z.string().trim().min(1).max(80)
const price = z.number().int().min(0).max(10_000_000)
const wallet = z.string().trim().regex(/^(01[3-9]\d{8,9})?$/, 'Enter a valid mobile wallet number')
const text = z.string().trim().max(500)
const url = z.union([z.literal(''), z.string().url().max(600), z.string().regex(/^\/[\w./-]+$/)]).transform((v) => v || null)
const sort = z.number().int().min(0).max(999)
const base = { name, nameBn: name }
const shapes = {
  category: z.object({ ...base, imageUrl: url, sort, active: z.boolean() }),
  item: z.object({ ...base, description: text, descriptionBn: text, price, imageUrl: url, dailyStock: z.number().int().min(0).max(10000).default(0), sort, inStock: z.boolean(), active: z.boolean() }),
  combo: z.object({ ...base, description: text, descriptionBn: text, basePrice: price, imageUrl: url, active: z.boolean() }),
  step: z.object({ ...base, sort, minSelect: z.number().int().min(0).max(50), maxSelect: z.number().int().min(1).max(50) }),
  option: z.object({ ...base, sort, price, layerImageUrl: url, active: z.boolean() }),
}
const entity = z.enum(['category', 'item', 'combo', 'step', 'option'])
const parents = { category: null, item: 'categoryId', combo: null, step: 'comboId', option: 'stepId' } as const

const schema = z.discriminatedUnion('action', [
  z.object({ action: z.literal('save'), entity, id: z.string().optional(), parentId: z.string().optional(), data: z.record(z.string(), z.unknown()) }),
  z.object({ action: z.literal('remove'), entity: z.enum(['combo', 'step', 'option']), id: z.string() }),
  z.object({ action: z.literal('addStaff'), name, email: z.string().trim().toLowerCase().regex(/^[a-z0-9._@+-]{3,80}$/, 'Username: English letters and numbers, no spaces'), password: z.string().min(8).max(72), role: z.enum(['OWNER', 'MANAGER', 'CASHIER', 'WAITER', 'RIDER', 'KITCHEN']) }),
  z.object({ action: z.literal('staff'), id: z.string(), password: z.string().min(8).max(72).optional(), active: z.boolean().optional() }),
  z.object({ action: z.literal('item'), id: z.string(), price: price.optional(), inStock: z.boolean().optional(), active: z.boolean().optional(), featured: z.boolean().optional(), badge: z.enum(['', 'BEST', 'NEW', 'SPICY']).optional() }),
  z.object({ action: z.literal('addItem'), categoryId: z.string(), name, nameBn: name, price }),
  z.object({ action: z.literal('deleteItem'), id: z.string() }),
  z.object({ action: z.literal('addCategory'), name, nameBn: name }),
  z.object({ action: z.literal('deleteCategory'), id: z.string() }),
  z.object({ action: z.literal('deleteStaff'), id: z.string() }),
  z.object({ action: z.literal('wallets'), bkashNumber: wallet.optional(), nagadNumber: wallet.optional(), rocketNumber: wallet.optional(), cashEnabled: z.boolean().optional(), bkashEnabled: z.boolean().optional(), nagadEnabled: z.boolean().optional(), rocketEnabled: z.boolean().optional(), onlineOrderingEnabled: z.boolean().optional() }),
])

export const POST = route(async (req) => {
  const b = await parseBody(req, schema)
  const me = await requireStaff(b.action === 'staff' || b.action === 'addStaff' || b.action === 'deleteStaff' ? 'staff.manage' : b.action === 'wallets' ? 'settings.manage' : 'menu.manage')
  await prisma.$transaction(async (tx) => {
    let entityId = '1'
    let details: Record<string, string | number | boolean> = {}
    if (b.action === 'save') {
      const parsed = shapes[b.entity].safeParse(b.data)
      if (!parsed.success) throw new HttpError(400, `Check the ${String(parsed.error.issues[0].path[0])} field`)
      const data: Record<string, unknown> = parsed.data
      if (b.entity === 'step' && Number(data.minSelect) > Number(data.maxSelect)) throw new HttpError(400, 'Min cannot exceed max')
      const parent = parents[b.entity]
      if (!b.id && parent) {
        if (!b.parentId) throw new HttpError(400, 'Missing parent')
        data[parent] = b.parentId
      }
      const model = { category: tx.category, item: tx.menuItem, combo: tx.comboTemplate, step: tx.comboStep, option: tx.comboOption }[b.entity] as any
      entityId = (b.id ? await model.update({ where: { id: b.id }, data }) : await model.create({ data })).id
      details = { entity: b.entity }
    } else if (b.action === 'remove') {
      const model = { combo: tx.comboTemplate, step: tx.comboStep, option: tx.comboOption }[b.entity] as any
      await model.delete({ where: { id: b.id } })
      entityId = b.id
      details = { entity: b.entity }
    } else if (b.action === 'addStaff') {
      if (!canManageRole(me.role, b.role)) throw new HttpError(403, 'Only an owner can add an owner')
      if (await tx.staff.findUnique({ where: { email: b.email } })) throw new HttpError(409, 'This username is taken')
      entityId = (await tx.staff.create({ data: { name: b.name, email: b.email, role: b.role, passwordHash: await bcrypt.hash(b.password, 10) } })).id
      details = { role: b.role }
    } else if (b.action === 'staff') {
      const target = await tx.staff.findUniqueOrThrow({ where: { id: b.id } })
      if (!canManageRole(me.role, target.role)) throw new HttpError(403, 'Only an owner can change an owner')
      if (b.active === false && target.id === me.id) throw new HttpError(400, 'You cannot disable yourself')
      await tx.staff.update({ where: { id: b.id }, data: { active: b.active, passwordHash: b.password ? await bcrypt.hash(b.password, 10) : undefined } })
      await tx.staffSession.deleteMany({ where: { staffId: b.id } })
      entityId = b.id
      details = { passwordChanged: !!b.password, ...(b.active === undefined ? {} : { active: b.active }) }
    } else if (b.action === 'item') {
      const { action: _, id, ...data } = b
      await tx.menuItem.update({ where: { id }, data })
      entityId = id
      details = data as Record<string, number | boolean>
    } else if (b.action === 'addItem') {
      const { action: _, ...data } = b
      entityId = (await tx.menuItem.create({ data })).id
      details = data
    } else if (b.action === 'deleteItem') {
      await tx.menuItem.delete({ where: { id: b.id } })
      entityId = b.id
    } else if (b.action === 'addCategory') {
      entityId = (await tx.category.create({ data: { name: b.name, nameBn: b.nameBn, sort: await tx.category.count() + 1 } })).id
    } else if (b.action === 'deleteCategory') {
      if (await tx.menuItem.count({ where: { categoryId: b.id } })) throw new HttpError(409, 'Delete the items in this category first')
      await tx.category.delete({ where: { id: b.id } })
      entityId = b.id
    } else if (b.action === 'deleteStaff') {
      const target = await tx.staff.findUniqueOrThrow({ where: { id: b.id } })
      if (target.id === me.id || !canManageRole(me.role, target.role)) throw new HttpError(403, 'You cannot delete this account')
      if (await tx.auditLog.count({ where: { staffId: b.id } })) throw new HttpError(409, 'This staff has history. Use Disable instead')
      await tx.staffSession.deleteMany({ where: { staffId: b.id } })
      await tx.staff.delete({ where: { id: b.id } })
      entityId = b.id
    } else {
      const { action: _, ...data } = b
      await tx.settings.update({ where: { id: 1 }, data })
      details = data
    }
    await audit(tx, { staffId: me.id, action: `ADMIN_${b.action.toUpperCase()}`, entity: b.action, entityId, details })
  })
  return json({ ok: true })
})
