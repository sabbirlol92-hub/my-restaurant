import { z } from 'zod'
import { prisma } from '@/lib/db'
import { HttpError, json, route } from '@/lib/http'
import { requireStaff } from '@/lib/staff-auth'
import { getSettings, parseTheme } from '@/lib/settings'

const hex = z.string().regex(/^#[0-9a-fA-F]{6}$/)
const schema = z.object({ preset: z.enum(['warm', 'light', 'dark']), primary: hex })

export const GET = route(async () => {
  await requireStaff('settings.manage')
  return json(parseTheme((await getSettings()).theme))
})

export const POST = route(async (req) => {
  await requireStaff('settings.manage')
  const p = schema.safeParse(await req.json())
  if (!p.success) throw new HttpError(400, 'Invalid colour')
  const theme = { ...parseTheme((await getSettings()).theme), ...p.data, button: p.data.primary, custom: true }
  await prisma.settings.update({ where: { id: 1 }, data: { theme } })
  return json({ ok: true })
})
