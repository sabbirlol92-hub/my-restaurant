import 'server-only'
import { cookies } from 'next/headers'
import type { Staff } from '@prisma/client'
import { prisma } from '@/lib/db'
import { randomToken, sha256 } from '@/lib/crypto'
import { HttpError } from '@/lib/http'
import { can, type Permission } from '@/lib/rbac'

export const STAFF_COOKIE = 'rq_staff'
const SESSION_HOURS = 12

export type SessionStaff = Pick<Staff, 'id' | 'name' | 'email' | 'role'>

export async function createStaffSession(staffId: string) {
  const token = randomToken()
  const expiresAt = new Date(Date.now() + SESSION_HOURS * 3600_000)
  await prisma.staffSession.create({ data: { staffId, tokenHash: sha256(token), expiresAt } })
  const jar = await cookies()
  jar.set(STAFF_COOKIE, token, {
    httpOnly: true,
    secure: true,
    sameSite: 'none',
    path: '/',
    expires: expiresAt,
  })
}

export async function destroyStaffSession() {
  const jar = await cookies()
  const token = jar.get(STAFF_COOKIE)?.value
  if (token) await prisma.staffSession.deleteMany({ where: { tokenHash: sha256(token) } })
  jar.delete(STAFF_COOKIE)
}

/** Re-reads the staff row on every request so disabled staff and role changes apply immediately. */
export async function getStaff(): Promise<SessionStaff | null> {
  const token = (await cookies()).get(STAFF_COOKIE)?.value
  if (!token) return null
  const session = await prisma.staffSession.findUnique({
    where: { tokenHash: sha256(token) },
    include: { staff: { select: { id: true, name: true, email: true, role: true, active: true } } },
  })
  if (!session || session.expiresAt < new Date() || !session.staff.active) return null
  const { active: _active, ...staff } = session.staff
  return staff
}

export async function requireStaff(...perms: Permission[]): Promise<SessionStaff> {
  const staff = await getStaff()
  if (!staff) throw new HttpError(401, 'Please sign in')
  if (perms.length && !perms.some((p) => can(staff.role, p))) throw new HttpError(403, 'You do not have permission for this action')
  return staff
}
