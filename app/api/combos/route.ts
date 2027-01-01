import { prisma } from '@/lib/db'
import { json, route } from '@/lib/http'

export const GET = route(async () => json(await prisma.comboTemplate.findMany({
  where: { active: true },
  include: { steps: { orderBy: { sort: 'asc' }, include: { options: { where: { active: true }, orderBy: { sort: 'asc' } } } } },
})))
