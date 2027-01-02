import { z } from 'zod'
import { prisma } from '@/lib/db'
import { audit } from '@/lib/audit'
import { json, parseBody, route } from '@/lib/http'
import { requireStaff } from '@/lib/staff-auth'

export const GET = route(async () => {
  await requireStaff('settings.manage')
  return json({ settings: await prisma.settings.findUnique({ where: { id: 1 } }), zones: await prisma.deliveryZone.findMany({ orderBy: { sort: 'asc' } }) })
})

const name = z.string().trim().min(1).max(80)
const money = z.number().int().min(0).max(10_000_000)
const schema = z.union([
  z.object({ shop: z.object({ restaurantName: name, restaurantNameBn: name, address: z.string().trim().max(200), phone: z.string().trim().max(40), binNumber: z.string().trim().max(40), vatPercent: z.number().min(0).max(50), serviceChargePercent: z.number().min(0).max(50), serviceChargeDineInOnly: z.boolean() }) }),
  z.object({ zone: z.object({ name, nameBn: name, fee: money, freeAbove: money.nullable(), etaMinutes: z.number().int().min(5).max(300), active: z.boolean() }), id: z.string().max(40).optional() }),
])

export const POST = route(async (req) => {
  const me = await requireStaff('settings.manage')
  const b = await parseBody(req, schema)
  await prisma.$transaction(async (tx) => {
    if ('shop' in b) await tx.settings.update({ where: { id: 1 }, data: b.shop })
    else if (b.id) await tx.deliveryZone.update({ where: { id: b.id }, data: b.zone })
    else await tx.deliveryZone.create({ data: b.zone })
    await audit(tx, { staffId: me.id, action: 'SETTINGS_SAVED', entity: 'shop' in b ? 'Settings' : 'DeliveryZone', details: b })
  })
  return json({ ok: true })
})
