import { prisma } from '@/lib/db'
import { json, route } from '@/lib/http'
import { requireStaff } from '@/lib/staff-auth'

export const GET = route(async () => {
  await requireStaff('orders.create')
  const [items, combos, tables, restaurant] = await Promise.all([
    prisma.menuItem.findMany({ where: { active: true, inStock: true, category: { active: true } }, orderBy: { name: 'asc' }, select: { id: true, name: true, price: true, imageUrl: true, category: { select: { imageUrl: true, name: true, sort: true } }, modifierGroups: { orderBy: { sort: 'asc' }, include: { options: { orderBy: { sort: 'asc' } } } } } }),
    prisma.comboTemplate.findMany({ where: { active: true }, include: { steps: { orderBy: { sort: 'asc' }, include: { options: { where: { active: true }, orderBy: { sort: 'asc' } } } } } }),
    prisma.diningTable.findMany({ where: { active: true }, orderBy: { number: 'asc' }, select: { id: true, number: true, zone: true } }),
    prisma.settings.findUnique({ where: { id: 1 }, select: { vatPercent: true, serviceChargePercent: true, serviceChargeDineInOnly: true, restaurantName: true, address: true, phone: true, binNumber: true } }),
  ])
  return json({ items, combos, tables, restaurant })
})
