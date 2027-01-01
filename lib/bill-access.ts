import 'server-only'
import { prisma } from '@/lib/db'
import { safeEqual, sha256 } from '@/lib/crypto'
import { getDeviceHash } from '@/lib/device'
import { HttpError } from '@/lib/http'

/**
 * Customer authorization for a bill.
 * - Delivery/Pickup: capability key from the tracking link (only its hash is stored).
 * - Dine-in: the caller's device must belong to the bill's table session.
 */
export async function authorizeCustomerBill(billId: string, key: string | null) {
  const bill = await prisma.bill.findUnique({ where: { id: billId }, include: { tableSession: true } })
  if (!bill) throw new HttpError(404, 'Bill not found')
  if (bill.mode === 'DINE_IN') {
    const device = await getDeviceHash()
    if (!bill.tableSession || !bill.tableSession.deviceHashes.includes(device)) {
      throw new HttpError(403, 'This bill belongs to another table session')
    }
    return { bill, deviceHash: device }
  }
  if (!key || !bill.accessKeyHash || !safeEqual(sha256(`bill:${key}`), bill.accessKeyHash)) {
    throw new HttpError(403, 'Invalid tracking link')
  }
  return { bill, deviceHash: null }
}

export async function loadBillView(billId: string) {
  return prisma.bill.findUniqueOrThrow({
    where: { id: billId },
    include: {
      zone: true,
      tableSession: { select: { id: true, status: true, sessionPin: true, primaryDeviceHash: true, tableId: true } },
      orders: { include: { items: true }, orderBy: { createdAt: 'asc' } },
    },
  })
}
