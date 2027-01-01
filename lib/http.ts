import 'server-only'
import { NextResponse } from 'next/server'
import { ZodError, type ZodType } from 'zod'

export class HttpError extends Error {
  constructor(public status: number, message: string, public code?: string) {
    super(message)
  }
}

export const json = (data: unknown, init?: ResponseInit) =>
  NextResponse.json(data, { ...init, headers: { 'Cache-Control': 'no-store', ...(init?.headers ?? {}) } })

type Handler<C> = (req: Request, ctx: C) => Promise<Response>

/**
 * Wraps a route handler: maps HttpError/ZodError to JSON responses and, for mutations,
 * requires the custom `x-rq` header. Browsers cannot send custom headers cross-origin
 * without a CORS preflight (which this app never grants), which blocks CSRF even though
 * cookies are SameSite=None for the embedded preview.
 */
export function route<C = unknown>(fn: Handler<C>): Handler<C> {
  return async (req, ctx) => {
    try {
      if (req.method !== 'GET' && req.method !== 'HEAD' && req.headers.get('x-rq') !== '1') {
        throw new HttpError(403, 'Forbidden')
      }
      return await fn(req, ctx)
    } catch (e) {
      if (e instanceof HttpError) return json({ error: e.message, code: e.code }, { status: e.status })
      if (e instanceof ZodError) {
        return json({ error: e.issues[0]?.message ?? 'Invalid input', issues: e.issues }, { status: 400 })
      }
      console.error('[api] unhandled error', e)
      return json({ error: 'Something went wrong' }, { status: 500 })
    }
  }
}

export async function parseBody<T>(req: Request, schema: ZodType<T>): Promise<T> {
  let raw: unknown
  try {
    raw = await req.json()
  } catch {
    throw new HttpError(400, 'Invalid JSON body')
  }
  return schema.parse(raw)
}

export function clientIp(req: Request) {
  return req.headers.get('x-forwarded-for')?.split(',')[0]?.trim() || req.headers.get('x-real-ip') || 'unknown'
}
