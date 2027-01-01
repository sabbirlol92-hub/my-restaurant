import { prisma } from '@/lib/db'
import { json, route } from '@/lib/http'

export const GET = route(async () => json(await prisma.category.findMany({
  where: { active: true }, orderBy: { sort: 'asc' },
  include: { items: { where: { active: true, inStock: true }, orderBy: { sort: 'asc' }, include: { modifierGroups: { orderBy: { sort: 'asc' }, include: { options: { orderBy: { sort: 'asc' } } } } } } },
})))
