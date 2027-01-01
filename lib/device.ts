import 'server-only'
import { cookies } from 'next/headers'
import { sha256 } from '@/lib/crypto'
import { HttpError } from '@/lib/http'

export const DEVICE_COOKIE = 'rq_dev'

/** The proxy issues an HttpOnly random device id; only its hash is stored in the DB. */
export async function getDeviceHash(): Promise<string> {
  const id = (await cookies()).get(DEVICE_COOKIE)?.value
  if (!id || id.length < 20) throw new HttpError(400, 'Device not recognised. Please reload the page.')
  return sha256(`device:${id}`)
}
