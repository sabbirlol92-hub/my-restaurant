import 'server-only'
import { createHash, createHmac, hkdfSync, randomBytes, randomInt, timingSafeEqual } from 'node:crypto'

let cachedKey: Buffer | null = null

/**
 * HMAC key for table QR/NFC tokens. Prefers QR_SIGNING_SECRET; otherwise derives a
 * dedicated sub-key from the project's SUPABASE_JWT_SECRET via HKDF so the raw JWT
 * secret is never used directly. Fails closed when neither is configured.
 */
function signingKey(): Buffer {
  if (cachedKey) return cachedKey
  const explicit = process.env.QR_SIGNING_SECRET
  if (explicit && explicit.length >= 32) {
    cachedKey = Buffer.from(explicit, 'utf8')
    return cachedKey
  }
  const base = process.env.SUPABASE_JWT_SECRET
  if (!base || base.length < 32) {
    throw new Error('QR_SIGNING_SECRET is not configured')
  }
  cachedKey = Buffer.from(hkdfSync('sha256', base, 'shorshe-qr-salt', 'table-qr-signing-v1', 32))
  return cachedKey
}

export function signTable(tableId: string, version: number) {
  return createHmac('sha256', signingKey()).update(`table:${tableId}:${version}`).digest('base64url').slice(0, 32)
}

export function verifyTableToken(tableId: string, version: number, token: string | null | undefined) {
  if (!token || token.length !== 32) return false
  const expected = Buffer.from(signTable(tableId, version))
  const given = Buffer.from(token)
  return expected.length === given.length && timingSafeEqual(expected, given)
}

/** Deterministic per-order tracking capability so idempotent replays return the same link. */
export function deriveBillKey(idempotencyKey: string) {
  return createHmac('sha256', signingKey()).update(`bill-key:${idempotencyKey}`).digest('base64url')
}

export const sha256 = (v: string) => createHash('sha256').update(v).digest('hex')
export const randomToken = (bytes = 32) => randomBytes(bytes).toString('base64url')
export const randomPin = () => String(randomInt(0, 10000)).padStart(4, '0')

export function safeEqual(a: string, b: string) {
  const ab = Buffer.from(a)
  const bb = Buffer.from(b)
  return ab.length === bb.length && timingSafeEqual(ab, bb)
}
