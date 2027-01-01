'use client'
import useSWR from 'swr'
import { api, fetcher } from '@/lib/api-client'

type Data = {
  staff: { id: string; name: string; email: string; role: string; active: boolean }[]
  categories: { id: string; name: string; items: { id: string; name: string; price: number; inStock: boolean; active: boolean }[] }[]
  settings: { bkashNumber: string; nagadNumber: string; rocketNumber: string }
}
const input = 'rounded border p-2'
const button = 'rounded bg-brand px-3 py-2 text-brand-foreground'

export default function Menu() {
  const { data, error, mutate } = useSWR<Data>('/api/admin', fetcher)
  async function save(body: Record<string, unknown>) {
    try { await api('/api/admin', { body }); await mutate(); return true } catch (e) { alert((e as Error).message); return false }
  }
  const values = (e: React.FormEvent<HTMLFormElement>) => { e.preventDefault(); return Object.fromEntries(new FormData(e.currentTarget)) as Record<string, string> }
  if (error) return <p className="p-4">{error.message} <a className="underline" href="/admin/login">Sign in</a></p>
  if (!data) return <p className="p-4">Loading…</p>
  return (
    <main className="mx-auto max-w-xl p-4">
      <h1 className="text-2xl font-bold">Menu</h1>
      <form className="mt-4 flex flex-wrap gap-2" onSubmit={async (e) => { const form = e.currentTarget; if (await save({ action: 'addCategory', ...values(e) })) form.reset() }}>
        <input name="name" required placeholder="New category" className={input} />
        <input name="nameBn" required placeholder="বাংলা নাম" className={input} />
        <button className={button}>+ Add category</button>
      </form>
      {data.categories.map((c) => (
        <section key={c.id} className="mt-6">
          <h2 className="flex justify-between font-bold">{c.name}<button className="text-sm text-red-700" onClick={() => { if (confirm(`Delete category ${c.name}?`)) void save({ action: 'deleteCategory', id: c.id }) }}>Delete category</button></h2>
          {c.items.map((i) => (
            <div key={i.id} className="flex flex-wrap items-center gap-2 border-b py-2">
              <span className="flex-1">{i.name}</span>
              <span>৳<input aria-label="Price" type="number" min="0" defaultValue={i.price / 100} className={`${input} w-24`} onBlur={(e) => { const p = Math.round(Number(e.target.value) * 100); if (e.target.value && p !== i.price) void save({ action: 'item', id: i.id, price: p }) }} /></span>
              <label><input type="checkbox" checked={i.inStock} onChange={() => save({ action: 'item', id: i.id, inStock: !i.inStock })} /> Stock</label>
              <label><input type="checkbox" checked={i.active} onChange={() => save({ action: 'item', id: i.id, active: !i.active })} /> Show</label>
              <button className="text-red-700" onClick={() => { if (confirm(`Delete ${i.name}?`)) void save({ action: 'deleteItem', id: i.id }) }}>Delete</button>
            </div>
          ))}
          <form className="mt-2 flex flex-wrap gap-2" onSubmit={async (e) => { const form = e.currentTarget; const v = values(e); if (await save({ action: 'addItem', categoryId: c.id, name: v.name, nameBn: v.nameBn, price: Math.round(Number(v.price) * 100) })) form.reset() }}>
            <input name="name" required placeholder="Name" className={input} />
            <input name="nameBn" required placeholder="বাংলা নাম" className={input} />
            <input name="price" required type="number" min="0" placeholder="৳" className={`${input} w-24`} />
            <button className={button}>Add</button>
          </form>
        </section>
      ))}
    </main>
  )
}
