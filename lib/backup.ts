import 'server-only'
import { prisma } from '@/lib/db'

/** Business data only: no passwords or sessions. */
export async function backup() {
  const [categories, bills, expenses, ingredients, zones] = await Promise.all([
    prisma.category.findMany({ include: { items: { include: { modifierGroups: { include: { options: true } } } } } }),
    prisma.bill.findMany({ omit: { accessKeyHash: true }, include: { orders: { include: { items: true } } } }),
    prisma.expense.findMany(), prisma.ingredient.findMany(), prisma.deliveryZone.findMany(),
  ])
  const combos = await prisma.comboTemplate.findMany({ include: { steps: { include: { options: true } } } })
  return JSON.stringify({ at: new Date(), bookings: await prisma.booking.findMany(), ratings: await prisma.rating.findMany(), categories, combos, bills, expenses, ingredients, zones })
}
