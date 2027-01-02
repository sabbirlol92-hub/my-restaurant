import { z } from 'zod'
import { prisma } from '@/lib/db'
import { HttpError, json, route } from '@/lib/http'
import { requireStaff } from '@/lib/staff-auth'

const schema = z.object({ itemId: z.string().min(1), images: z.array(z.string().url().max(500).startsWith('https://')).max(6) })

export const GET = route(async () => {
  await requireStaff('menu.manage')
  return json(await prisma.menuItem.findMany({ orderBy: [{ sort: 'asc' }, { name: 'asc' }], select: { id: true, name: true, toppingImages: true } }))
})

export const POST = route(async (req) => {
  await requireStaff('menu.manage')
  const p = schema.safeParse(await req.json())
  if (!p.success) throw new HttpError(400, 'Up to 6 pictures per dish')
  await prisma.menuItem.update({ where: { id: p.data.itemId }, data: { toppingImages: p.data.images } })
  return json({ ok: true })
})
