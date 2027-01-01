import 'server-only'
import { prisma } from '@/lib/db'
import { HttpError } from '@/lib/http'

/**
 * Fixed-window rate limiter stored in Postgres so it works across Vercel function
 * instances without an extra service. Atomic via a single upsert statement.
 */
export async function rateLimit(key: string, limit: number, windowSeconds: number) {
  const rows = await prisma.$queryRaw<{ count: number }[]>`
    INSERT INTO "RateLimit" ("key", "count", "windowStart")
    VALUES (${key}, 1, now())
    ON CONFLICT ("key") DO UPDATE SET
      "count" = CASE WHEN "RateLimit"."windowStart" < now() - make_interval(secs => ${windowSeconds}) THEN 1 ELSE "RateLimit"."count" + 1 END,
      "windowStart" = CASE WHEN "RateLimit"."windowStart" < now() - make_interval(secs => ${windowSeconds}) THEN now() ELSE "RateLimit"."windowStart" END
    RETURNING "count"`
  if ((rows[0]?.count ?? 0) > limit) {
    throw new HttpError(429, 'Too many requests. Please wait a moment and try again.', 'RATE_LIMITED')
  }
}
