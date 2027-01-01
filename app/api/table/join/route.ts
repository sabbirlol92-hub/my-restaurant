import { z } from 'zod'
import { prisma } from '@/lib/db'
import { safeEqual } from '@/lib/crypto'
import { getDeviceHash } from '@/lib/device'
import { HttpError, json, parseBody, route } from '@/lib/http'
import { rateLimit } from '@/lib/rate-limit'
import { notifyOps } from '@/lib/realtime-server'
import { getLiveSession, getVerifiedTable } from '@/lib/table-session'

const schema = z.object({
  tableId: z.string().min(1).max(40),
  token: z.string().min(1).max(64),
  pin: z.string().regex(/^\d{4}$/).optional(),
})

export const POST = route(async (req) => {
  const { tableId, token, pin } = await parseBody(req, schema)
  const table = await getVerifiedTable(tableId, token)
  const device = await getDeviceHash()
  const session = await getLiveSession(table.id)
  if (!session) throw new HttpError(409, 'This table is free now — reload to start ordering', 'TABLE_FREE')
  if (session.deviceHashes.includes(device)) return json({ ok: true, joined: true })

  if (pin) {
    // PIN guessing is limited per device and per table session.
    await rateLimit(`join-pin:${device}`, 5, 600)
    await rateLimit(`join-pin-session:${session.id}`, 15, 600)
    if (!safeEqual(pin, session.sessionPin)) throw new HttpError(403, 'Incorrect PIN', 'BAD_PIN')
    await prisma.tableSession.update({ where: { id: session.id }, data: { deviceHashes: { push: device } } })
    await notifyOps('tables')
    return json({ ok: true, joined: true })
  }

  await rateLimit(`join-req:${device}`, 3, 600)
  const pending = await prisma.joinRequest.findFirst({ where: { tableSessionId: session.id, deviceHash: device, status: 'PENDING' } })
  if (!pending) {
    const reqRow = await prisma.joinRequest.create({ data: { tableSessionId: session.id, deviceHash: device } })
    await prisma.alert.create({
      data: {
        type: 'JOIN_REQUEST',
        tableNumber: table.number,
        billId: session.bill?.id,
        refId: reqRow.id,
        message: `A guest wants to join Table ${table.number}`,
      },
    })
    await notifyOps('alerts', { sound: true })
  }
  return json({ ok: true, joined: false, status: 'PENDING' })
})
