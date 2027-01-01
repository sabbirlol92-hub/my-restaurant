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

export default function Manage() {
  const { data, error, mutate } = useSWR<Data>('/api/admin', fetcher)
  async function save(body: Record<string, unknown>) {
    try { await api('/api/admin', { body }); await mutate(); return true } catch (e) { alert((e as Error).message); return false }
  }
  const values = (e: React.FormEvent<HTMLFormElement>) => { e.preventDefault(); return Object.fromEntries(new FormData(e.currentTarget)) as Record<string, string> }
  if (error) return <p className="p-4">{error.message} <a className="underline" href="/admin/login">Sign in</a></p>
  if (!data) return <p className="p-4">Loading…</p>
  return (
    <main className="mx-auto max-w-xl p-4">
      <h1 className="text-2xl font-bold">Manage</h1>
      <h2 className="mb-2 mt-6 font-bold">Wallet numbers</h2>
      <form className="flex flex-col gap-2" onSubmit={async (e) => { if (await save({ action: 'wallets', ...values(e) })) alert('Saved') }}>
        {(['bkashNumber', 'nagadNumber', 'rocketNumber'] as const).map((k) => <label key={k} className="flex flex-col">{k.replace('Number', '')}<input name={k} defaultValue={data.settings[k]} className={input} /></label>)}
        <button className={button}>Save numbers</button>
      </form>
      {data.categories.map((c) => (
        <section key={c.id} className="mt-6">
          <h2 className="font-bold">{c.name}</h2>
          {c.items.map((i) => (
            <div key={i.id} className="flex flex-wrap items-center gap-2 border-b py-2">
              <span className="flex-1">{i.name}</span>
              <span>৳<input aria-label="Price" type="number" min="0" defaultValue={i.price / 100} className={`${input} w-24`} onBlur={(e) => { const p = Math.round(Number(e.target.value) * 100); if (e.target.value && p !== i.price) void save({ action: 'item', id: i.id, price: p }) }} /></span>
              <label><input type="checkbox" checked={i.inStock} onChange={() => save({ action: 'item', id: i.id, inStock: !i.inStock })} /> Stock</label>
              <label><input type="checkbox" checked={i.active} onChange={() => save({ action: 'item', id: i.id, active: !i.active })} /> Show</label>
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
      {data.staff.length > 0 && <h2 className="mt-8 font-bold">Staff</h2>}
      {data.staff.length > 0 && (
        <form className="my-3 flex flex-col gap-2 rounded border p-3" onSubmit={async (e) => { const form = e.currentTarget; if (await save({ action: 'addStaff', ...values(e) })) { form.reset(); alert('Staff added') } }}>
          <b>Add staff</b>
          <input name="name" required placeholder="Name" className={input} />
          <input name="email" required placeholder="Username or Gmail" autoCapitalize="none" className={input} />
          <input name="password" type="password" required minLength={8} placeholder="Password (8+)" className={input} />
          <select name="role" defaultValue="WAITER" className={input}>{['CASHIER', 'WAITER', 'KITCHEN', 'RIDER', 'MANAGER', 'OWNER'].map((r) => <option key={r}>{r}</option>)}</select>
          <button className={button}>Add</button>
        </form>
      )}
      {data.staff.map((s) => (
        <div key={s.id} className="border-b py-3">
          <p>{s.name} ({s.role}) {!s.active && '— disabled'}<br /><span className="text-sm">{s.email}</span></p>
          <form className="mt-1 flex flex-wrap gap-2" onSubmit={async (e) => { const form = e.currentTarget; if (await save({ action: 'staff', id: s.id, password: values(e).password })) { form.reset(); alert('Password changed') } }}>
            <input name="password" type="password" required minLength={8} placeholder="New password" className={input} />
            <button className={button}>Change</button>
            <button type="button" className="rounded border px-3" onClick={() => save({ action: 'staff', id: s.id, active: !s.active })}>{s.active ? 'Disable' : 'Enable'}</button>
          </form>
        </div>
      ))}
    </main>
  )
}
