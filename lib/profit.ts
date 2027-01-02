import { prisma } from '@/lib/db'

/** Sales (paid bills, VAT excluded) minus raw material and other costs. Poisha. */
export async function profit(start: Date, end: Date) {
  const range = { gte: start, lt: end }
  const [s, e] = await Promise.all([
    prisma.bill.aggregate({ where: { status: 'PAID', paidAt: range }, _sum: { total: true, vat: true }, _count: true }),
    prisma.expense.aggregate({ where: { createdAt: range, refund: false }, _sum: { amount: true } }),
  ])
  const sales = s._sum.total ?? 0, vat = s._sum.vat ?? 0, cost = e._sum.amount ?? 0
  return { bills: s._count, sales, vat, cost, profit: sales - vat - cost }
}
