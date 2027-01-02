import { z } from 'zod'
import { prisma } from '@/lib/db'
import { randomPin } from '@/lib/crypto'
import { getDeviceHash } from '@/lib/device'
import { clientIp, json, parseBody, route } from '@/lib/http'
import { rateLimit } from '@/lib/rate-limit'
import { notifyOps } from '@/lib/realtime-server'
import { getSettings } from '@/lib/settings'
import { getLiveSession, getVerifiedTable, touchSession } from '@/lib/table-session'

const schema = z.object({ tableId: z.string().min(1).max(40), token: z.string().min(1).max(64) })

/** Claims a table (first scanner) or reports the caller's standing in the live session. */
export const POST = route(async (req) => {
  const { tableId, token } = await parseBody(req, schema)
  await rateLimit(`table-session:${clientIp(req)}`, 300, 60)
  const table = await getVerifiedTable(tableId, token)
  const device = await getDeviceHash()

  let session = await getLiveSession(table.id)
  if (!session) {
    const settings = await getSettings()
    try {
      await prisma.$transaction(async (tx) => {
        // Serialise concurrent first scans of the same table.
        await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${`table:${table.id}`}))`
        const existing = await tx.tableSession.findFirst({ where: { tableId: table.id, status: { not: 'CLOSED' } } })
        if (existing) return
        const created = await tx.tableSession.create({
          data: {
            tableId: table.id,
            primaryDeviceHash: device,
            deviceHashes: [device],
            sessionPin: randomPin(),
            expiresAt: new Date(Date.now() + settings.sessionInactivityMinutes * 60_000),
          },
        })
        await tx.bill.create({ data: { mode: 'DINE_IN', tableSessionId: created.id, tableNumber: table.number } })
      })
    } catch (e) {
      console.error('[table-session] claim failed', e)
    }
    session = await getLiveSession(table.id)
    await notifyOps('tables')
  }
  if (!session) return json({ state: 'error' }, { status: 500 })

  if (session.primaryDeviceHash === 'staff') {
    // Staff opened this table; the first guest to scan becomes its owner (atomic).
    await prisma.tableSession.updateMany({ where: { id: session.id, primaryDeviceHash: 'staff' }, data: { primaryDeviceHash: device, deviceHashes: [device] } })
    session = await getLiveSession(table.id)
    if (!session) return json({ state: 'error' }, { status: 500 })
  }

  if (session.deviceHashes.includes(device)) {
    await touchSession(session.id)
    return json({
      state: 'member',
      tableNumber: table.number,
      tableName: table.name,
      billId: session.bill?.id,
      sessionStatus: session.status,
      isPrimary: session.primaryDeviceHash === device,
      pin: session.primaryDeviceHash === device ? session.sessionPin : null,
    })
  }

  const request = await prisma.joinRequest.findFirst({
    where: { tableSessionId: session.id, deviceHash: device },
    orderBy: { createdAt: 'desc' },
  })
  return json({ state: 'occupied', tableNumber: table.number, tableName: table.name, joinStatus: request?.status ?? null })
})
