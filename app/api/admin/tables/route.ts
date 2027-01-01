import { z } from 'zod'
import { prisma } from '@/lib/db'
import { audit } from '@/lib/audit'
import { HttpError, json, parseBody, route } from '@/lib/http'
import { requireStaff } from '@/lib/staff-auth'

const schema = z.discriminatedUnion('action', [
  z.object({ action: z.literal('add'), number: z.number().int().min(1).max(999), zone: z.string().trim().min(1).max(40), capacity: z.number().int().min(1).max(50) }),
  z.object({ action: z.literal('rotate'), id: z.string() }),
  z.object({ action: z.literal('remove'), id: z.string() }),
])

export const POST = route(async (req) => {
  const b = await parseBody(req, schema)
  const me = await requireStaff('tables.manage')
  await prisma.$transaction(async (tx) => {
    let id: string
    if (b.action === 'add') {
      const old = await tx.diningTable.findUnique({ where: { number: b.number } })
      if (old?.active) throw new HttpError(409, `Table ${b.number} already exists`)
      const data = { number: b.number, name: `Table ${b.number}`, zone: b.zone, capacity: b.capacity, active: true }
      id = old
        ? (await tx.diningTable.update({ where: { id: old.id }, data: { ...data, tokenVersion: { increment: 1 } } })).id
        : (await tx.diningTable.create({ data })).id
    } else {
      id = b.id
      if (b.action === 'remove' && (await tx.tableSession.count({ where: { tableId: id, status: { not: 'CLOSED' } } }))) throw new HttpError(409, 'Close this table first (Floor page)')
      await tx.diningTable.update({ where: { id }, data: b.action === 'remove' ? { active: false } : { tokenVersion: { increment: 1 } } })
    }
    await audit(tx, { staffId: me.id, action: `TABLE_${b.action.toUpperCase()}`, entity: 'DiningTable', entityId: id })
  })
  return json({ ok: true })
})
