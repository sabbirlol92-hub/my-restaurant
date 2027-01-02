import { backup } from '@/lib/backup'
import { route } from '@/lib/http'
import { requireStaff } from '@/lib/staff-auth'

export const GET = route(async () => {
  await requireStaff('settings.manage')
  return new Response(await backup(), { headers: { 'Content-Type': 'application/json', 'Content-Disposition': `attachment; filename="backup-${new Date().toISOString().slice(0, 10)}.json"`, 'Cache-Control': 'no-store' } })
})
