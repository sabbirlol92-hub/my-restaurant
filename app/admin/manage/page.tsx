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
      <h1 className="text-2xl font-bold">Payment methods</h1>
      <h2 className="mb-2 mt-6 font-bold">Payment options</h2>
      {['cash', 'bkash', 'nagad', 'rocket'].map((p) => { const k = `${p}Enabled`; const on = !!(data.settings as unknown as Record<string, boolean>)[k]; return (
        <div key={p} className="flex items-center justify-between border-b py-2 capitalize">{p}
          <button aria-pressed={on} className={`min-w-14 rounded-full px-3 py-1 text-sm font-bold text-white ${on ? 'bg-green-700' : 'bg-red-700'}`} onClick={() => void save({ action: 'wallets', [k]: !on })}>{on ? 'On' : 'Off'}</button>
        </div>) })}
      <h2 className="mb-2 mt-6 font-bold">bKash, Nagad and Rocket accounts</h2>
      <form className="flex flex-col gap-2" onSubmit={async (e) => { if (await save({ action: 'wallets', ...values(e) })) alert('Saved') }}>
        {(['bkashNumber', 'nagadNumber', 'rocketNumber'] as const).map((k) => <label key={k} className="flex flex-col">{k.replace('Number', '')}<input name={k} defaultValue={data.settings[k]} className={input} /></label>)}
        <button className={button}>Save payment details</button>
      </form>
    </main>
  )
}
