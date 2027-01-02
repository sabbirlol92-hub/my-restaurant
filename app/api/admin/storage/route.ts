import { prisma } from '@/lib/db'
import { audit } from '@/lib/audit'
import { HttpError, json, route } from '@/lib/http'
import { requireStaff } from '@/lib/staff-auth'
import { uploadImage } from '@/lib/storage'

export const GET = route(async () => {
  await requireStaff('settings.manage')
  const [db] = await prisma.$queryRaw<{ size: bigint }[]>`select pg_database_size(current_database()) as size`
  const files = await prisma.$queryRaw<{ name: string; size: bigint }[]>`
    select name, coalesce((metadata->>'size')::bigint, 0) as size from storage.objects where bucket_id = 'assets' order by created_at desc`
  const base = process.env.SUPABASE_URL ?? process.env.NEXT_PUBLIC_SUPABASE_URL
  return json({
    dbBytes: Number(db.size),
    files: files.map((f) => ({ name: f.name, size: Number(f.size), url: `${base}/storage/v1/object/public/assets/${f.name}` })),
    options: await prisma.comboOption.findMany({ orderBy: { name: 'asc' }, select: { id: true, name: true, layerImageUrl: true } }),
    items: await prisma.menuItem.findMany({ orderBy: { name: 'asc' }, select: { id: true, name: true, imageUrl: true } }),
  })
})

// Multipart form: "upload" (itemId + file), "deleteFile" (name) or "deleteItem" (itemId).
export const POST = route(async (req) => {
  const me = await requireStaff('menu.manage', 'settings.manage')
  const form = await req.formData()
  const action = String(form.get('action'))
  const itemId = String(form.get('itemId') ?? '')
  const name = String(form.get('name') ?? '')
  // Upload only: returns the URL, the edit form saves it.
  if (action === 'file') {
    await requireStaff('menu.manage')
    return json({ url: await uploadImage(form.get('file'), 'menu') })
  }
  await requireStaff('settings.manage')
  if (action === 'upload') {
    await prisma.menuItem.findUniqueOrThrow({ where: { id: itemId } })
    await prisma.menuItem.update({ where: { id: itemId }, data: { imageUrl: await uploadImage(form.get('file'), 'menu') } })
  } else if (action === 'layer') {
    await prisma.comboOption.findUniqueOrThrow({ where: { id: itemId } })
    await prisma.comboOption.update({ where: { id: itemId }, data: { layerImageUrl: await uploadImage(form.get('file'), 'combo') } })
  } else if (action === 'deleteItem') {
    await prisma.menuItem.delete({ where: { id: itemId } })
  } else if (action === 'deleteFile') {
    if (!/^[a-z]+\/[A-Za-z0-9._-]+$/.test(name)) throw new HttpError(400, 'Invalid file')
    const base = process.env.SUPABASE_URL ?? process.env.NEXT_PUBLIC_SUPABASE_URL
    const key = process.env.SUPABASE_SECRET_KEY ?? process.env.SUPABASE_SERVICE_ROLE_KEY
    if (!base || !key) throw new HttpError(503, 'Storage is not configured')
    const res = await fetch(`${base}/storage/v1/object/assets/${name}`, { method: 'DELETE', headers: { apikey: key, ...(key.startsWith('sb_') ? {} : { Authorization: `Bearer ${key}` }) } })
    if (!res.ok) throw new HttpError(502, 'Delete failed')
    await prisma.$executeRaw`update "MenuItem" set "toppingImages" = array(select u from unnest("toppingImages") u where u not like ${'%/assets/' + name})`
    await prisma.category.updateMany({ where: { imageUrl: { endsWith: `/assets/${name}` } }, data: { imageUrl: null } })
    await prisma.menuItem.updateMany({ where: { imageUrl: { endsWith: `/assets/${name}` } }, data: { imageUrl: null } })
  } else throw new HttpError(400, 'Unknown action')
  await audit(prisma, { staffId: me.id, action: `STORAGE_${action.toUpperCase()}`, entity: 'Storage', entityId: itemId || name, details: {} })
  return json({ ok: true })
})
