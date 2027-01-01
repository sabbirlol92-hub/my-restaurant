import { prisma } from '@/lib/db'
import { json, route } from '@/lib/http'

export const GET = route(async () => json(await prisma.deliveryZone.findMany({ where: { active: true }, orderBy: { sort: 'asc' } })))
