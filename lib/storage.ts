import 'server-only'
import { randomBytes } from 'node:crypto'
import { HttpError } from '@/lib/http'

const ALLOWED: Record<string, string> = { 'image/png': 'png', 'image/jpeg': 'jpg', 'image/webp': 'webp' }
const FOLDERS = new Set(['menu', 'combo', 'branding', 'payments'])

/** Uploads to the public Supabase Storage bucket "assets" using the server-only service key. */
export async function uploadImage(file: FormDataEntryValue | null, folder: string) {
  if (!FOLDERS.has(folder)) throw new HttpError(400, 'Invalid upload folder')
  if (!(file instanceof File) || file.size === 0) throw new HttpError(400, 'Choose an image to upload')
  if (file.size > 4 * 1024 * 1024) throw new HttpError(400, 'Images must be 4 MB or smaller')
  const ext = ALLOWED[file.type]
  if (!ext) throw new HttpError(400, 'Use a PNG, JPEG or WebP image')

  const bytes = new Uint8Array(await file.arrayBuffer())
  const isPng = bytes[0] === 0x89 && bytes[1] === 0x50
  const isJpg = bytes[0] === 0xff && bytes[1] === 0xd8
  const isWebp = bytes[8] === 0x57 && bytes[9] === 0x45 && bytes[10] === 0x42 && bytes[11] === 0x50
  if (!(isPng || isJpg || isWebp)) throw new HttpError(400, 'File content is not a supported image')

  const url = process.env.SUPABASE_URL ?? process.env.NEXT_PUBLIC_SUPABASE_URL
  const key = process.env.SUPABASE_SECRET_KEY ?? process.env.SUPABASE_SERVICE_ROLE_KEY
  if (!url || !key) throw new HttpError(503, 'Storage is not configured')

  const path = `${folder}/${Date.now()}-${randomBytes(6).toString('hex')}.${ext}`
  const res = await fetch(`${url}/storage/v1/object/assets/${path}`, {
    method: 'POST',
    headers: { apikey: key, ...(key.startsWith('sb_') ? {} : { Authorization: `Bearer ${key}` }), 'Content-Type': file.type, 'x-upsert': 'false' },
    body: bytes,
  })
  if (!res.ok) {
    console.error('[storage] upload failed', res.status, await res.text().catch(() => ''))
    throw new HttpError(502, 'Upload failed')
  }
  return `${url}/storage/v1/object/public/assets/${path}`
}
