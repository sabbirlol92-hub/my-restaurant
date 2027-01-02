'use client'
import { useState } from 'react'
import useSWR from 'swr'
import { api, fetcher } from '@/lib/api-client'
import { formatBDT } from '@/lib/money'

type Report = {
  sums: { count: number; total: number; subtotal: number; vat: number; serviceCharge: number; deliveryFee: number }
  days: Record<string, number>; methods: Record<string, number>; modes: Record<string, number>
  items: { name: string; qty: number; amount: number }[]
  bills: { id: string; billNumber: number; mode: string; tableNumber: number | null; paymentMethod: string | null; subtotal: number; vat: number; serviceCharge: number; deliveryFee: number; total: number; paidAt: string; discount: number; discountReason: string | null; discountBy: string | null }[]
  shifts: { id: string; openedAt: string; openedBy: string; closedAt: string | null; expectedCash: number | null; countedCash: number | null }[]
}
const dhaka = (ms: number) => new Date(ms + 6 * 3600_000).toISOString().slice(0, 10)
const modeName: Record<string, string> = { DINE_IN: 'Table', DELIVERY: 'Delivery', PICKUP: 'Pickup / Platter' }

function Rows({ title, rows }: { title: string; rows: [string, string][] }) {
  return (
    <section className="mb-3 rounded-lg border p-4">
      <h2 className="mb-1 font-bold">{title}</h2>
      {rows.length === 0 && <p>No sales.</p>}
      {rows.map(([label, value]) => <div key={label} className="flex justify-between gap-3 py-0.5 text-sm"><span>{label}</span><b>{value}</b></div>)}
    </section>
  )
}

export default function Reports() {
  const today = dhaka(Date.now())
  const [from, setFrom] = useState(today)
  const [to, setTo] = useState(today)
  const { data, error, mutate } = useSWR<Report>(`/api/admin/reports?from=${from}&to=${to}`, fetcher, { refreshInterval: 30000 })
  const quick: [string, string][] = [['Today', today], ['Last 7 days', dhaka(Date.now() - 6 * 86400_000)], ['This month', `${today.slice(0, 8)}01`], ['This year', `${today.slice(0, 4)}-01-01`]]
  const money = (map: Record<string, number>, name: (k: string) => string = (k) => k) => Object.entries(map).map(([k, v]) => [name(k), formatBDT(v)] as [string, string])

  function download() {
    if (!data) return
    const head = ['Bill', 'Paid at', 'Type', 'Table', 'Method', 'Subtotal', 'VAT', 'Service', 'Delivery', 'Discount', 'Total']
    const rows = data.bills.map((b) => [b.billNumber, new Date(b.paidAt).toLocaleString('en-GB', { timeZone: 'Asia/Dhaka' }).replace(',', ''), b.mode, b.tableNumber ?? '', b.paymentMethod ?? '',
      ...[b.subtotal, b.vat, b.serviceCharge, b.deliveryFee, b.discount, b.total].map((v) => v / 100)])
    const a = document.createElement('a')
    a.href = URL.createObjectURL(new Blob(['\ufeff' + [head, ...rows].map((r) => r.join(',')).join('\n')], { type: 'text/csv;charset=utf-8' }))
    a.download = `sales-${from}-to-${to}.csv`
    a.click()
    URL.revokeObjectURL(a.href)
  }

  return (
    <main className="mx-auto max-w-xl p-4">
      <h1 className="mb-3 text-2xl font-bold">Sales report</h1>
      <div className="mb-2 flex flex-wrap gap-2">
        {quick.map(([label, start]) => <button key={label} aria-pressed={from === start && to === today} className="rounded-full border px-3 py-1 text-sm" onClick={() => { setFrom(start); setTo(today) }}>{label}</button>)}
      </div>
      <div className="mb-3 flex flex-wrap items-center gap-2 text-sm">
        <input type="date" aria-label="Start date" value={from} max={to} onChange={(e) => e.target.value && setFrom(e.target.value)} />
        <span>to</span>
        <input type="date" aria-label="End date" value={to} min={from} onChange={(e) => e.target.value && setTo(e.target.value)} />
      </div>
      {error && <p role="alert">{error.message}</p>}
      {!data && !error && <p>Loading…</p>}
      {data && <>
        <section className="mb-3 rounded-lg border p-4">
          <p className="text-sm">Total sales</p>
          <p className="text-3xl font-extrabold">{formatBDT(data.sums.total)}</p>
          <p className="text-sm">{data.sums.count} paid bills</p>
        </section>
        <Rows title="Breakdown" rows={[['Food', formatBDT(data.sums.subtotal)], ['VAT', formatBDT(data.sums.vat)], ['Service charge', formatBDT(data.sums.serviceCharge)], ['Delivery fee', formatBDT(data.sums.deliveryFee)]]} />
        <Rows title="By payment method" rows={money(data.methods)} />
        <Rows title="Discounts given" rows={data.bills.filter((b) => b.discount > 0).map((b) => [`#${b.billNumber} ${b.discountReason} (${b.discountBy})`, formatBDT(b.discount)])} />
        <section className="mb-3 rounded-lg border p-4">
          <h2 className="mb-1 font-bold">Shifts</h2>
          {data.shifts.map((s) => <p key={s.id} className="text-sm">{new Date(s.openedAt).toLocaleString()} · {s.openedBy}: {s.closedAt ? `expected ${formatBDT(s.expectedCash!)}, counted ${formatBDT(s.countedCash!)}, difference ${formatBDT(s.countedCash! - s.expectedCash!)}` : 'still open'}</p>)}
        </section>
        <Rows title="By order type" rows={money(data.modes, (k) => modeName[k] ?? k)} />
        <Rows title="By day" rows={money(data.days)} />
        <Rows title="Items sold" rows={data.items.map((i) => [`${i.name} × ${i.qty}`, formatBDT(i.amount)])} />
        <details className="mb-3 rounded-lg border p-4">
          <summary className="font-bold">Refund a bill</summary>
          {data.bills.map((b) => <div key={b.id} className="flex justify-between py-1 text-sm"><span>#{b.billNumber} · {formatBDT(b.total)} · {b.paymentMethod}</span><button className="rounded border px-3 text-red-700" onClick={() => {
            const reason = prompt(`Refund ${formatBDT(b.total)} for bill #${b.billNumber}? Write the reason.`)?.trim()
            if (reason) void api('/api/admin/refund', { body: { id: b.id, reason } }).then(() => mutate()).catch((e: Error) => alert(e.message))
          }}>Refund</button></div>)}
        </details>
        <button className="rounded bg-brand px-4 py-2 text-brand-foreground disabled:opacity-50" disabled={!data.bills.length} onClick={download}>Download for Excel (CSV)</button>
      </>}
    </main>
  )
}
