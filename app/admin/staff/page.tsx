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

export default function Staff() {
  const { data, error, mutate } = useSWR<Data>('/api/admin', fetcher)
  async function save(body: Record<string, unknown>) {
    try { await api('/api/admin', { body }); await mutate(); return true } catch (e) { alert((e as Error).message); return false }
  }
  const values = (e: React.FormEvent<HTMLFormElement>) => { e.preventDefault(); return Object.fromEntries(new FormData(e.currentTarget)) as Record<string, string> }
  if (error) return <p className="p-4">{error.message} <a className="underline" href="/admin/login">Sign in</a></p>
  if (!data) return <p className="p-4">Loading…</p>
  return (
    <main className="mx-auto max-w-xl p-4">
      <h1 className="text-2xl font-bold">Staff</h1>
      {data.staff.length > 0 && <p />}
      {data.staff.length > 0 && (
        <form className="my-3 flex flex-col gap-2 rounded border p-3" onSubmit={async (e) => { const form = e.currentTarget; if (await save({ action: 'addStaff', ...values(e) })) { form.reset(); alert('Staff added') } }}>
          <b>Add staff</b>
          <input name="name" required placeholder="Name" className={input} />
          <input name="email" required placeholder="Username or Gmail" autoCapitalize="none" className={input} />
          <input name="password" type="password" required minLength={8} placeholder="Password (8+)" className={input} />
          <select name="role" defaultValue="WAITER" className={input}>{['CASHIER', 'WAITER', 'KITCHEN', 'RIDER', 'MANAGER', 'OWNER'].map((r) => <option key={r} value={r}>{({ CASHIER: 'Cashier: orders and payments', WAITER: 'Waiter: floor and tables', KITCHEN: 'Kitchen: kitchen only', RIDER: 'Rider: online delivery', MANAGER: 'Manager: everything', OWNER: 'Owner: everything' } as Record<string, string>)[r]}</option>)}</select>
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
            <button type="button" className="text-red-700" onClick={() => { if (confirm(`Delete ${s.name}?`)) void save({ action: 'deleteStaff', id: s.id }) }}>Delete</button>
          </form>
        </div>
      ))}
    </main>
  )
}
