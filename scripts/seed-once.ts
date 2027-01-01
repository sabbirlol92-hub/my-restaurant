import { PrismaClient } from '@prisma/client'

// Seeds only an empty database, so redeploys never touch live data.
async function main() {
  const prisma = new PrismaClient()
  const tables = await prisma.diningTable.count()
  await prisma.$disconnect()
  if (tables === 0) await import('../prisma/seed')
}

main()
