import { json, route } from '@/lib/http'
import { destroyStaffSession } from '@/lib/staff-auth'

export const POST = route(async () => {
  await destroyStaffSession()
  return json({ ok: true })
})
