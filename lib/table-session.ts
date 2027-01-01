import 'server-only'
import { prisma } from '@/lib/db'
import { verifyTableToken } from '@/lib/crypto'
import { HttpError } from '@/lib/http'
import { getSettings } from '@/lib/settings'

export async function getVerifiedTable(tableId: string, token: string) {
  const table = await prisma.diningTable.findUnique({ where: { id: tableId } })
  if (!table || !table.active || !verifyTableToken(table.id, table.tokenVersion, token)) {
    throw new HttpError(403, 'This table QR code is invalid or has been replaced. Please ask staff for help.', 'BAD_TABLE_TOKEN')
  }
  return table
}

/**
 * Returns the table's live session, closing it first if it idled past its expiry
 * with nothing ordered. Sessions with live orders stay locked until staff close them.
 */
export async function getLiveSession(tableId: string) {
  await releasePaidTables()
  const session = await prisma.tableSession.findFirst({
    where: { tableId, status: { not: 'CLOSED' } },
    include: { bill: { include: { orders: { select: { status: true } } } } },
    orderBy: { startedAt: 'desc' },
  })
  if (!session) return null
  const hasLiveOrders = session.bill?.orders.some((o) => o.status !== 'REJECTED' && o.status !== 'CANCELLED') ?? false
  if (session.expiresAt < new Date() && !hasLiveOrders) {
    await prisma.tableSession.update({
      where: { id: session.id },
      data: { status: 'CLOSED', closedAt: new Date(), closeReason: 'INACTIVITY_AUTO_EXPIRE' },
    })
    return null
  }
  return session
}

export async function touchSession(sessionId: string) {
  const s = await getSettings()
  await prisma.tableSession.update({
    where: { id: sessionId },
    data: { lastActivityAt: new Date(), expiresAt: new Date(Date.now() + s.sessionInactivityMinutes * 60_000) },
  })
}

/** Validates that this device belongs to the open session of the given table (dine-in only). */
export async function requireSessionMember(tableId: string, token: string, deviceHash: string) {
  const table = await getVerifiedTable(tableId, token)
  const session = await getLiveSession(table.id)
  if (!session || !session.deviceHashes.includes(deviceHash)) {
    throw new HttpError(403, 'Your device is not part of this table session', 'NOT_SESSION_MEMBER')
  }
  return { table, session }
}

/** Frees tables whose bill was paid more than the configured minutes ago. Unpaid bills are never touched. */
export async function releasePaidTables() {
  const s = await prisma.settings.findUnique({ where: { id: 1 }, select: { paidTableFreeMinutes: true } })
  const cutoff = new Date(Date.now() - (s?.paidTableFreeMinutes ?? 30) * 60_000)
  await prisma.tableSession.updateMany({
    where: { status: { not: 'CLOSED' }, bill: { is: { status: 'PAID', paidAt: { lt: cutoff } } } },
    data: { status: 'CLOSED', closedAt: new Date(), closeReason: 'PAID_AUTO_FREE' },
  })
}
