import bcrypt from 'bcryptjs'
import { z } from 'zod'
import { prisma } from '@/lib/db'
import { HttpError, clientIp, json, parseBody, route } from '@/lib/http'
import { rateLimit } from '@/lib/rate-limit'
import { homeFor } from '@/lib/rbac'
import { createStaffSession } from '@/lib/staff-auth'

export const POST = route(async (req) => {
  const b = await parseBody(req, z.object({ email: z.string().trim().min(3).max(80), password: z.string().min(1).max(100) }))
  await rateLimit(`login-ip:${clientIp(req)}`, 60, 600)
  await rateLimit(`login:${clientIp(req)}:${b.email.toLowerCase()}`, 10, 600)
  const s = await prisma.staff.findUnique({ where: { email: b.email.toLowerCase() } })
  if (!s?.active || !(await bcrypt.compare(b.password, s.passwordHash))) throw new HttpError(401, 'Wrong email or password')
  await createStaffSession(s.id)
  return json({ home: homeFor(s.role) })
})
