import { z } from 'zod'
import { prisma } from '@/lib/db'
import { getDeviceHash } from '@/lib/device'
import { json, parseBody, route } from '@/lib/http'
import { rateLimit } from '@/lib/rate-limit'
import { notifyOps } from '@/lib/realtime-server'
import { requireSessionMember } from '@/lib/table-session'

const text = { waiter: 'calls a waiter', water: 'needs water', bill: 'wants the bill', clean: 'requests cleaning' }
export const POST = route(async (req) => {
  const b = await parseBody(req, z.object({ tableId: z.string(), token: z.string(), kind: z.enum(['waiter', 'water', 'bill', 'clean']) }))
  const device = await getDeviceHash()
  const { table, session } = await requireSessionMember(b.tableId, b.token, device)
  await rateLimit(`alert:${device}:${b.kind}`, 3, 300)
  const type = b.kind === 'clean' ? 'CLEAN_TABLE' : b.kind === 'bill' ? 'BILL_REQUEST' : 'CALL_WAITER'
  await prisma.alert.create({ data: { type, tableNumber: table.number, billId: session.bill?.id, message: `Table ${table.number} ${text[b.kind]}` } })
  await notifyOps('alerts', { sound: true })
  return json({ ok: true })
})
