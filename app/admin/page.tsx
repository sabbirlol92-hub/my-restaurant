'use client'
import useSWR from 'swr'
import { api, fetcher } from '@/lib/api-client'
import { useRealtime } from '@/lib/realtime-client'
import { formatBDT } from '@/lib/money'

type Bill = { id: string; billNumber: number; mode: string; tableNumber: number | null; total: number; paymentMethod: string; senderNumber: string | null; trxId: string | null }

export default function Admin() {
  const { data, error, mutate } = useSWR<Bill[]>('/api/staff/orders?view=billing', fetcher, { refreshInterval: 5000 })
  const { data: day } = useSWR<{ total: number; count: number; top: [string, number][]; low: { name: string; left: number }[] }>('/api/admin/today', fetcher, { refreshInterval: 30000 })
  useRealtime(['rq-ops'], () => void mutate())
  return (
    <main className="mx-auto max-w-xl p-4">
      {day && <section className="mb-4 rounded-lg border p-4">
        <b>আজকের সারাংশ: {formatBDT(day.total)} · {day.count} bills</b>
        {day.top.length > 0 && <p className="text-sm">Top: {day.top.map(([n, q]) => `${n} (${q})`).join(', ')}</p>}
        {day.low.map((i) => <p key={i.name} role="alert" className="font-bold text-red-700">⚠️ {i.name}: {i.left} left</p>)}
      </section>}
      <h1 className="mb-4 text-2xl font-bold">Payments to verify</h1>
      {error && <p role="alert">{error.message} <a className="underline" href="/admin/login">Sign in</a></p>}
      {data?.length === 0 && <p>Nothing waiting.</p>}
      {data?.map((b) => (
        <div key={b.id} className="mb-3 rounded-lg border p-4">
          <p className="font-bold">Bill #{b.billNumber}, {b.tableNumber ? `Table ${b.tableNumber}` : b.mode}: {formatBDT(b.total)}</p>
          <p className="text-sm">{b.paymentMethod} {b.senderNumber} {b.trxId}</p>
          <button className="mt-2 rounded bg-brand px-4 py-2 text-brand-foreground" onClick={() => { if (confirm(`Received ${formatBDT(b.total)}?`)) void api('/api/staff/orders', { body: { action: 'paid', id: b.id, expected: b.total } }).catch((e: Error) => alert(e.message)).finally(() => mutate()) }}>Mark paid</button>
        </div>
      ))}
    </main>
  )
}
