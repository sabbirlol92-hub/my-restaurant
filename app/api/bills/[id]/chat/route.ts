import { z } from 'zod'
import { prisma } from '@/lib/db'
import { authorizeCustomerBill } from '@/lib/bill-access'
import { json, parseBody, route } from '@/lib/http'
import { rateLimit } from '@/lib/rate-limit'
import { notifyOps } from '@/lib/realtime-server'

type Ctx = { params: Promise<{ id: string }> }
export const GET = route<Ctx>(async (req, { params }) => {
  const { bill } = await authorizeCustomerBill((await params).id, new URL(req.url).searchParams.get('key'))
  const t = await prisma.chatThread.findUnique({ where: { billId: bill.id }, include: { messages: { orderBy: { createdAt: 'asc' }, take: 100, select: { id: true, sender: true, body: true } } } })
  return json(t?.messages ?? [])
})
export const POST = route<Ctx>(async (req, { params }) => {
  const b = await parseBody(req, z.object({ body: z.string().trim().min(1).max(500) }))
  const { bill } = await authorizeCustomerBill((await params).id, null)
  await rateLimit(`chat:${bill.id}`, 20, 600)
  const message = { create: { sender: 'CUSTOMER' as const, body: b.body } }
  await prisma.chatThread.upsert({ where: { billId: bill.id }, create: { billId: bill.id, messages: message }, update: { lastMessageAt: new Date(), messages: message } })
  await notifyOps('orders', { sound: true })
  return json({ ok: true })
})
