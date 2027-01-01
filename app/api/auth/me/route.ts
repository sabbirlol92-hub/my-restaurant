import { json, route } from '@/lib/http'
import { requireStaff } from '@/lib/staff-auth'

export const GET = route(async () => json({ role: (await requireStaff()).role }))
