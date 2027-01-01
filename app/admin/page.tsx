'use client'
import useSWR from 'swr'
import { api, fetcher } from '@/lib/api-client'
import { useRealtime } from '@/lib/realtime-client'
import { formatBDT } from '@/lib/money'

type Bill = { id: string; billNumber: number; mode: string; tableNumber: number | null; total: number; paymentMethod: string; senderNumber: string | null; trxId: string | null }

export default function Admin() {
  const { data, error, mutate } = useSWR<Bill[]>('/api/staff/orders?view=billing', fetcher, { refreshInterval: 5000 })
  useRealtime(['rq-ops'], () => void mutate())
  return (
    <main className="mx-auto max-w-xl p-4">
      <h1 className="mb-4 text-2xl font-bold">Payments to verify</h1>
      <p className="mb-4 flex gap-4 underline"><a href="/admin/floor">Floor</a><a href="/admin/online">Online orders</a><a href="/admin/manage">Manage</a><a href="/admin/storage">Storage</a><button onClick={() => api('/api/auth/logout', { body: {} }).then(() => { location.href = '/admin/login' })}>Logout</button><a href="/admin/tables">Table QR</a></p>
      {error && <p role="alert">{error.message} <a className="underline" href="/admin/login">Sign in</a></p>}
      {data?.length === 0 && <p>Nothing waiting.</p>}
      {data?.map((b) => (
        <div key={b.id} className="mb-3 rounded-lg border p-4">
          <p className="font-bold">Bill #{b.billNumber}, {b.tableNumber ? `Table ${b.tableNumber}` : b.mode}: {formatBDT(b.total)}</p>
          <p className="text-sm">{b.paymentMethod} {b.senderNumber} {b.trxId}</p>
          <button className="mt-2 rounded bg-brand px-4 py-2 text-brand-foreground" onClick={() => { if (confirm(`Received ${formatBDT(b.total)}?`)) void api('/api/staff/orders', { body: { action: 'paid', id: b.id } }).finally(() => mutate()) }}>Mark paid</button>
        </div>
      ))}
    </main>
  )
}
