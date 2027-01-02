'use client'
import { useState } from 'react'
import useSWR from 'swr'
import { api, fetcher } from '@/lib/api-client'

type Row = { id: string; name: string; toppingImages: string[] }

export function Toppings() {
  const { data, mutate } = useSWR<Row[]>('/api/admin/toppings', fetcher)
  const [id, setId] = useState('')
  const [msg, setMsg] = useState('')
  const [busy, setBusy] = useState(false)
  const dish = data?.find((d) => d.id === id)
  const save = async (images: string[]) => {
    await api('/api/admin/toppings', { body: { itemId: id, images } })
    await mutate()
  }
  async function add(files: File[]) {
    if (!dish) return
    setBusy(true); setMsg('')
    const images = [...dish.toppingImages]
    try {
      for (const file of files.slice(0, 6 - images.length)) {
        const form = new FormData()
        form.set('action', 'file'); form.set('file', file)
        const res = await fetch('/api/admin/storage', { method: 'POST', headers: { 'x-rq': '1' }, body: form })
        const body = await res.json()
        if (!res.ok) throw new Error(body.error ?? 'Upload failed')
        images.push(body.url ?? body.data?.url)
      }
      await save(images); setMsg('Saved')
    } catch (e) { setMsg((e as Error).message) }
    setBusy(false)
  }
  return (
    <section className="mt-8 flex flex-col gap-3 rounded-xl border p-3">
      <h2 className="text-xl font-bold">3D ingredient pictures</h2>
      <p className="text-sm">These float around the dish on the order page. Use transparent PNG or WebP, about 500 × 500, up to 6 per dish.</p>
      <select aria-label="Dish" value={id} onChange={(e) => { setId(e.target.value); setMsg('') }}>
        <option value="">Choose a dish</option>
        {data?.map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}
      </select>
      {dish && <>
        <div className="flex flex-wrap gap-3">
          {dish.toppingImages.map((src) => (
            <div key={src} className="flex flex-col items-center gap-1">
              <img src={src} alt="" className="size-20 object-contain" />
              <button type="button" className="rounded border px-2 text-sm" onClick={() => void save(dish.toppingImages.filter((x) => x !== src)).catch((e) => setMsg(e.message))}>Remove</button>
            </div>
          ))}
        </div>
        <input type="file" multiple accept="image/png,image/webp" disabled={busy || dish.toppingImages.length >= 6} onChange={(e) => { void add([...(e.target.files ?? [])]); e.target.value = '' }} />
      </>}
      <p role="status">{busy ? 'Uploading…' : msg}</p>
    </section>
  )
}
