import { z } from 'zod'
import { authorizeCustomerBill } from '@/lib/bill-access'
import { prisma } from '@/lib/db'
import { HttpError, json, parseBody, route } from '@/lib/http'

export const POST = route<{ params: Promise<{ id: string }> }>(async (req, { params }) => {
  const b = await parseBody(req, z.object({ stars: z.number().int().min(1).max(5), comment: z.string().trim().max(300) }))
  const { bill } = await authorizeCustomerBill((await params).id, null)
  if (bill.status !== 'PAID') throw new HttpError(409, 'Please rate after paying')
  await prisma.rating.upsert({ where: { billId: bill.id }, create: { billId: bill.id, ...b }, update: b })
  return json({ ok: true })
})
