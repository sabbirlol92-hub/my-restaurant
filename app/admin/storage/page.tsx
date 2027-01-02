'use client'
import useSWR from 'swr'
import { Cleanup } from './cleanup'
import { fetcher } from '@/lib/api-client'

type Data = { options: { id: string; name: string; layerImageUrl: string | null }[]; dbBytes: number; files: { name: string; size: number; url: string }[]; items: { id: string; name: string; imageUrl: string | null }[] }
const mb = (n: number) => (n / 1048576).toFixed(1)

export default function Storage() {
  const { data, error, mutate } = useSWR<Data>('/api/admin/storage', fetcher)
  async function send(fields: Record<string, string | File>) {
    const form = new FormData()
    Object.entries(fields).forEach(([k, v]) => form.set(k, v))
    const res = await fetch('/api/admin/storage', { method: 'POST', headers: { 'x-rq': '1' }, body: form })
    if (!res.ok) alert((await res.json().catch(() => ({}))).error ?? 'Failed')
    await mutate()
  }
  if (error) return <p className="p-4">{error.message} <a className="underline" href="/admin">Back</a></p>
  if (!data) return <p className="p-4">Loading…</p>
  const used = data.files.reduce((s, f) => s + f.size, 0)
  return (
    <main className="mx-auto max-w-xl p-4">
      <h1 className="text-2xl font-bold">Storage</h1>
      <p className="underline"><a href="/admin">Back to admin</a></p>
      <p className="mt-4">Database: {mb(data.dbBytes)} / 500 MB<progress className="block w-full" max={500 * 1048576} value={data.dbBytes} /></p>
      <p className="mt-2">Images and files: {mb(used)} / 1024 MB<progress className="block w-full" max={1024 * 1048576} value={used} /></p>
      <p className="mt-1 text-sm">Free: database {mb(Math.max(0, 500 * 1048576 - data.dbBytes))} MB, files {mb(Math.max(0, 1024 * 1048576 - used))} MB</p>
      <Cleanup onDone={() => void mutate()} />
      <h2 className="mt-6 font-bold">Menu items</h2>
      {data.items.map((i) => (
        <div key={i.id} className="flex flex-wrap items-center gap-2 border-b py-2">
          {i.imageUrl && <img src={i.imageUrl} alt="" className="size-12 rounded object-cover" />}
          <span className="flex-1">{i.name}</span>
          <input aria-label={`Photo for ${i.name}`} type="file" accept="image/png,image/jpeg,image/webp" className="text-sm" onChange={(e) => { const file = e.target.files?.[0]; if (file) void send({ action: 'upload', itemId: i.id, file }) }} />
          <button className="rounded border px-3 py-1" onClick={() => { if (confirm(`Delete ${i.name} permanently?`)) void send({ action: 'deleteItem', itemId: i.id }) }}>Delete item</button>
        </div>
      ))}
      <h2 className="mt-6 font-bold">Platter photos (transparent PNG)</h2>
      {data.options.map((o) => (
        <div key={o.id} className="flex flex-wrap items-center gap-2 border-b py-2">
          {o.layerImageUrl && <img src={o.layerImageUrl} alt="" className="size-12 object-contain" />}
          <span className="flex-1">{o.name}</span>
          <input aria-label={`Platter photo for ${o.name}`} type="file" accept="image/png,image/webp" className="text-sm" onChange={(e) => { const file = e.target.files?.[0]; if (file) void send({ action: 'layer', itemId: o.id, file }) }} />
        </div>
      ))}
      <h2 className="mt-6 font-bold">Uploaded files</h2>
      {data.files.length === 0 && <p>No files.</p>}
      {data.files.map((f) => (
        <div key={f.name} className="flex items-center gap-2 border-b py-2">
          <img src={f.url} alt="" className="size-12 rounded object-cover" />
          <span className="flex-1 break-all text-sm">{f.name} ({mb(f.size)} MB)</span>
          <button className="rounded border px-3 py-1" onClick={() => { if (confirm('Delete this file?')) void send({ action: 'deleteFile', name: f.name }) }}>Delete</button>
        </div>
      ))}
    </main>
  )
}
