import { z } from 'zod'
import { prisma } from '@/lib/db'
import { HttpError, json, parseBody, route } from '@/lib/http'
import { requireStaff } from '@/lib/staff-auth'

export const GET = route(async () => {
  await requireStaff('alerts.manage')
  return json(await prisma.booking.findMany({ where: { at: { gte: new Date(Date.now() - 2 * 3600_000) } }, orderBy: { at: 'asc' }, take: 50 }))
})

const schema = z.union([
  z.object({ name: z.string().trim().min(1).max(80), phone: z.string().trim().min(6).max(20), tableNumber: z.number().int().min(1).max(999), guests: z.number().int().min(1).max(100), at: z.string().datetime() }),
  z.object({ deleteId: z.string().max(40) }),
])

export const POST = route(async (req) => {
  const me = await requireStaff('alerts.manage')
  const b = await parseBody(req, schema)
  if ('deleteId' in b) await prisma.booking.delete({ where: { id: b.deleteId } })
  else {
    const at = new Date(b.at).getTime()
    const clash = await prisma.booking.count({ where: { tableNumber: b.tableNumber, at: { gt: new Date(at - 2 * 3600_000), lt: new Date(at + 2 * 3600_000) } } })
    if (clash) throw new HttpError(409, 'This table is already booked around that time')
    await prisma.booking.create({ data: { ...b, createdBy: me.name } })
  }
  return json({ ok: true })
})
