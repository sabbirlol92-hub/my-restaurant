import { PrismaClient } from '@prisma/client'

// Seeds only an empty database, so redeploys never touch live data.
async function main() {
  const prisma = new PrismaClient()
  const staff = await prisma.staff.count()
  await prisma.$disconnect()
  if (staff === 0) await import('../prisma/seed')
}

main()
