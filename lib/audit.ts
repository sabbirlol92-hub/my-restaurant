import 'server-only'
import type { Prisma } from '@prisma/client'
import { prisma } from '@/lib/db'

type Tx = Prisma.TransactionClient | typeof prisma

export function audit(
  tx: Tx,
  entry: { staffId: string | null; action: string; entity: string; entityId?: string | null; details?: Prisma.InputJsonValue },
) {
  return tx.auditLog.create({
    data: {
      staffId: entry.staffId,
      action: entry.action,
      entity: entry.entity,
      entityId: entry.entityId ?? null,
      details: entry.details ?? {},
    },
  })
}
