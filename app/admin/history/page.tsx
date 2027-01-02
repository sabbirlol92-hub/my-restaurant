'use client'
import { useState } from 'react'
import useSWR from 'swr'
import { fetcher } from '@/lib/api-client'
import { formatBDT } from '@/lib/money'

const time = (d: string) => new Date(d).toLocaleTimeString('en-GB', { timeZone: 'Asia/Dhaka', hour: '2-digit', minute: '2-digit' })

export default function History() {
  const [date, setDate] = useState(() => new Date(Date.now() + 6 * 3600_000).toISOString().slice(0, 10))
  const [q, setQ] = useState('')
  const { data, error } = useSWR<any[]>(`/api/admin/history?date=${date}`, fetcher, { refreshInterval: 15000 })
  const shown = data?.filter((o) => `${o.no} ${o.by} ${o.where} ${o.bill.receivedBy} ${o.items.join(' ')}`.toLowerCase().includes(q.toLowerCase()))
  return (
    <main className="mx-auto max-w-xl p-4">
      <h1>Order history</h1>
      <div className="mb-3 flex flex-wrap gap-2">
        <input type="date" aria-label="Date" value={date} onChange={(e) => e.target.value && setDate(e.target.value)} />
        <input type="search" aria-label="Search" placeholder="Staff, table, food…" value={q} onChange={(e) => setQ(e.target.value)} />
        <button className="rounded-lg border px-3" onClick={() => { location.href = '/api/admin/backup' }}>⬇ Backup</button>
      </div>
      {error && <p role="alert">{error.message}</p>}
      {shown?.length === 0 && <p>No orders.</p>}
      {shown?.map((o) => (
        <div key={o.id} className="mb-2 rounded-lg border p-3 text-sm">
          <b>#{o.no} · {time(o.at)} · {o.where}</b>
          <p>অর্ডার নিয়েছে: <b>{o.by}</b></p>
          {o.items.map((i: string, n: number) => <p key={n}>{i}</p>)}
          <p>{formatBDT(o.amount)} · {o.status}{o.reason && ` (${o.reason})`}</p>
          <p>Bill #{o.bill.no} {formatBDT(o.bill.total)} · {o.bill.status} · {o.bill.method ?? '—'}{o.bill.trxId && ` · ${o.bill.trxId}`}</p>
          {o.bill.receivedBy && o.bill.paidAt && <p>টাকা নিয়েছে: <b>{o.bill.receivedBy}</b> · {time(o.bill.paidAt)}</p>}
        </div>
      ))}
    </main>
  )
}
