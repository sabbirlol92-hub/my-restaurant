'use client'
import { useState } from 'react'
import useSWR from 'swr'
import { Bookings } from '@/components/bookings'
import { AutoKot } from '@/components/auto-kot'
import { SoldOut } from '@/components/sold-out'
import { PosMenu } from '@/components/pos-menu'
import { api, fetcher } from '@/lib/api-client'
import { formatBDT } from '@/lib/money'
import { printReceipt } from '@/lib/print-receipt'
import { useRealtime } from '@/lib/realtime-client'

const btn = 'rounded-lg border px-3 py-2 text-sm font-bold'
const methods = ['CASH', 'BKASH', 'NAGAD', 'ROCKET']
const label: Record<string, string> = { CASH: 'Cash', BKASH: 'bKash', NAGAD: 'Nagad', ROCKET: 'Rocket' }
const since = (iso: string) => { const m = Math.max(0, Math.floor((Date.now() - Date.parse(iso)) / 60000)); return m < 60 ? `${m} min` : `${Math.floor(m / 60)}h ${m % 60}m` }

export default function Cashier() {
  const { data, error, mutate } = useSWR<any>('/api/staff/cashier', fetcher, { refreshInterval: 5000 })
  const [selected, setSelected] = useState('')
  const [adding, setAdding] = useState(false)
  useRealtime(['rq-ops'], () => void mutate())
  const send = (body: object, url = '/api/staff/cashier') => api(url, { body }).then(() => mutate()).then(() => true).catch((e: Error) => { alert(e.message); return false })
  if (error && !data) return <p className="p-4">{error.message}</p>
  if (!data) return <p className="p-4">Loading…</p>
  const table = data.tables.find((t: any) => t.id === selected)
  const session = table?.sessions[0]
  const bill = session?.bill
  const free = data.tables.filter((t: any) => !t.sessions.length)

  return (
    <main className="mx-auto max-w-xl p-4">
      <h1>Cashier</h1>
      <AutoKot />
      <Bookings />
      <SoldOut />
      <button className="mb-3 w-full rounded-xl bg-brand p-4 text-lg font-bold text-brand-foreground" onClick={() => { setSelected(''); setAdding(true) }}>+ New order</button>
      <div className="grid grid-cols-3 gap-2 sm:grid-cols-4">
        {data.tables.map((t: any) => {
          const s = t.sessions[0]
          return (
            <button key={t.id} onClick={() => setSelected(t.id)} className="rounded-xl p-3 text-center text-white" style={{ background: s ? '#b91c1c' : '#15803d', outline: selected === t.id ? '3px solid #3a1c12' : 'none' }}>
              <b className="block text-lg">{t.zone.toLowerCase() === 'room' ? 'Room' : 'T'} {t.number}</b>
              <span className="text-xs">{s ? `${since(s.startedAt)}${s.bill?.status === 'PAID' ? ' · Paid ✓' : ''}` : 'Free'}</span>
            </button>
          )
        })}
      </div>

      {table && (
        <section className="mt-3 rounded-xl border p-3">
          <b>Table {table.number}{bill && ` · Bill #${bill.billNumber}`}</b>
          {bill?.orders.flatMap((o: any) => o.items).map((i: any) => <div key={i.id} className="flex justify-between text-sm"><span>{i.qty}× {i.name}</span><span>{formatBDT(i.lineTotal)}{['OPEN', 'PENDING_COLLECTION'].includes(bill.status) && <button aria-label={`Cancel ${i.name}`} className="ml-2 text-red-700" onClick={() => { const reason = prompt(`Why cancel ${i.qty}× ${i.name}?`)?.trim(); if (reason) void send({ action: 'voidItem', itemId: i.id, reason }) }}>✕</button>}</span></div>)}
          {bill?.discount > 0 && <p className="text-sm">Discount −{formatBDT(bill.discount)} ({bill.discountReason})</p>}
          {bill && <p className="my-1 font-bold">Total {formatBDT(bill.total)}{bill.status === 'PAID' && ' · Paid'}</p>}
          <div className="my-2 flex flex-wrap gap-2">
            <button className={btn} onClick={() => setAdding(true)}>+ Add food</button>
            {bill && <button className={btn} onClick={() => printReceipt(bill, data.restaurant, bill.status === 'PAID' ? bill.paymentMethod : undefined)}>Print bill</button>}
            {session && <button className={btn} onClick={() => { if (confirm(`Free table ${table.number}?`)) void send({ action: 'free', sessionId: session.id }) }}>Free table</button>}
            {session && (
              <select aria-label="Move to another table" value="" onChange={(e) => {
                const to = free.find((t: any) => t.id === e.target.value)
                if (to && confirm(`Move table ${table.number} to table ${to.number}?`)) void send({ action: 'move', sessionId: session.id, tableId: to.id }).then((ok) => ok && setSelected(to.id))
              }}>
                <option value="">Change table…</option>
                {free.map((t: any) => <option key={t.id} value={t.id}>{t.zone} · {t.number}</option>)}
              </select>
            )}
          </div>
          {session && bill.status !== 'PAID' && data.tables.length - free.length > 1 && (
            <select aria-label="Merge another table" className="mb-2" value="" onChange={(e) => {
              const other = data.tables.find((t: any) => t.id === e.target.value)
              if (other && confirm(`Add table ${other.number}'s bill to table ${table.number}? Table ${other.number} becomes free.`)) void send({ action: 'merge', sessionId: session.id, otherSessionId: other.sessions[0].id })
            }}>
              <option value="">Merge bill from table…</option>
              {data.tables.filter((t: any) => t.id !== table.id && t.sessions[0] && t.sessions[0].bill?.status !== 'PAID' && t.sessions[0].bill?.total > 0).map((t: any) => <option key={t.id} value={t.id}>{t.zone} · {t.number} ({formatBDT(t.sessions[0].bill.total)})</option>)}
            </select>
          )}
          {bill && ['OPEN', 'PENDING_COLLECTION'].includes(bill.status) && bill.total > 0 && <Discount key={`d${bill.id}`} bill={bill} send={send} />}
          {bill && bill.status !== 'PAID' && bill.total > 0 && <Pay key={bill.id} bill={bill} send={send} />}
        </section>
      )}
      {adding && <PosMenu tableId={table?.id ?? ''} items={data.items} popular={data.popular} combos={data.combos} tables={data.tables} restaurant={data.restaurant} onDone={() => void mutate()} onClose={() => setAdding(false)} />}

      <Shift shift={data.shift} last={data.lastShift} send={send} />

      <section className="mt-4 rounded-xl border p-3">
        <b>Today’s collection ({data.today})</b>
        {[...methods, ...(data.paid.some((p: any) => p.method === 'NOT RECORDED') ? ['NOT RECORDED'] : [])].map((m) => {
          const p = data.paid.find((x: any) => x.method === m)
          return <div key={m} className="flex justify-between text-sm"><span>{label[m] ?? m} ({p?.count ?? 0})</span><b>{formatBDT(p?.total ?? 0)}</b></div>
        })}
        <div className="mt-1 flex justify-between font-bold"><span>Total</span><span>{formatBDT(data.paid.reduce((s: number, p: any) => s + p.total, 0))}</span></div>
      </section>

      <label className="mt-3 flex items-center gap-2 text-sm">Free paid tables automatically after
        <select value={data.restaurant.paidTableFreeMinutes} onChange={(e) => void send({ action: 'minutes', value: Number(e.target.value) })}>
          {[...new Set([10, 15, 20, 30, 45, 60, data.restaurant.paidTableFreeMinutes])].sort((a, b) => a - b).map((m) => <option key={m} value={m}>{m} min</option>)}
        </select>
      </label>
    </main>
  )
}

function Pay({ bill, send }: { bill: any; send: (body: object, url?: string) => Promise<boolean> }) {
  const [method, setMethod] = useState<string>(bill.paymentMethod ?? 'CASH')
  const [given, setGiven] = useState('')
  const [split, setSplit] = useState(false)
  const [second, setSecond] = useState('BKASH')
  const [amount, setAmount] = useState('')
  const part = split ? Math.round(Number(amount) * 100) : 0
  const other = second === method ? methods.find((m) => m !== method)! : second
  const badSplit = split && !(part > 0 && part < bill.total)
  const cashDue = method === 'CASH' ? bill.total - part : split && other === 'CASH' ? part : 0
  const change = Math.round(Number(given) * 100) - cashDue
  const short = cashDue > 0 && given !== '' && change < 0
  return (
    <div className="flex flex-col gap-2">
      {bill.trxId && <p className="text-sm">{bill.paymentMethod} TrxID {bill.trxId} from {bill.senderNumber}. Check your wallet app first.</p>}
      <select aria-label="Payment method" value={method} onChange={(e) => setMethod(e.target.value)}>{methods.map((m) => <option key={m} value={m}>{label[m]}</option>)}</select>
      <label className="text-sm"><input type="checkbox" checked={split} onChange={(e) => setSplit(e.target.checked)} /> Split payment</label>
      {split && <>
        <select aria-label="Second payment method" value={other} onChange={(e) => setSecond(e.target.value)}>{methods.filter((m) => m !== method).map((m) => <option key={m} value={m}>{label[m]}</option>)}</select>
        <input type="number" inputMode="decimal" min="0" placeholder={`Amount by ${label[other]} (৳)`} value={amount} onChange={(e) => setAmount(e.target.value)} />
        {!badSplit && <p className="text-sm">{label[method]} {formatBDT(bill.total - part)} + {label[other]} {formatBDT(part)}</p>}
      </>}
      {cashDue > 0 && !badSplit && <>
        <div className="flex flex-wrap gap-2"><button type="button" className="flex-1 rounded-lg border p-2 font-bold" onClick={() => setGiven(String(cashDue / 100))}>Exact</button>{[100, 200, 500, 1000].map((n) => <button key={n} type="button" className="flex-1 rounded-lg border p-2 font-bold" onClick={() => setGiven(String(n))}>৳{n}</button>)}</div>
        <input type="number" inputMode="decimal" min="0" placeholder="Cash received (৳)" value={given} onChange={(e) => setGiven(e.target.value)} />
        {given !== '' && <p className="text-lg font-bold" style={{ color: short ? '#b91c1c' : '#15803d' }}>{short ? `Short ${formatBDT(-change)}` : `Change to return ${formatBDT(change)}`}</p>}
      </>}
      <button disabled={short || badSplit} className="rounded-lg bg-brand p-3 font-bold text-brand-foreground disabled:opacity-50" onClick={() => { if (confirm(`Received ${formatBDT(bill.total)}?`)) void send({ action: 'paid', id: bill.id, method, expected: bill.total, ...(split ? { split: { method: other, amount: part } } : {}) }, '/api/staff/board') }}>Payment received</button>
    </div>
  )
}

function Discount({ bill, send }: { bill: any; send: (body: object, url?: string) => Promise<boolean> }) {
  return (
    <details className="mb-2">
      <summary className="text-sm font-bold">Discount</summary>
      <form className="mt-2 flex flex-col gap-2" onSubmit={(e) => { e.preventDefault(); const v = new FormData(e.currentTarget); void send({ action: 'discount', billId: bill.id, amount: Math.round(Number(v.get('amount')) * 100), reason: String(v.get('reason')) }) }}>
        <input name="amount" type="number" step="0.01" min="0" required placeholder="Discount (৳), 0 removes it" />
        <input name="reason" maxLength={200} placeholder="Reason" />
        <button className={btn}>Apply discount</button>
      </form>
    </details>
  )
}

function Shift({ shift, last, send }: { shift: any; last: any; send: (body: object, url?: string) => Promise<boolean> }) {
  const diff = last ? last.countedCash - last.expectedCash : 0
  return (
    <section className="mt-4 rounded-xl border p-3">
      <b>Shift</b>
      {shift && <p className="text-sm">Opened by {shift.openedBy}, {new Date(shift.openedAt).toLocaleString()} with {formatBDT(shift.openingCash)}</p>}
      <form className="mt-2 flex flex-wrap gap-2" onSubmit={async (e) => {
        e.preventDefault(); const f = e.currentTarget; const cash = Math.round(Number(new FormData(f).get('cash')) * 100)
        if (confirm(`${shift ? 'Close shift, drawer has' : 'Start shift with'} ${formatBDT(cash)}?`) && await send({ action: shift ? 'closeShift' : 'openShift', cash })) f.reset()
      }}>
        <input name="cash" type="number" step="0.01" min="0" required placeholder={shift ? 'Cash counted in drawer (৳)' : 'Opening cash (৳)'} className="min-w-0 flex-1" />
        <button className={btn}>{shift ? 'Close shift' : 'Start shift'}</button>
      </form>
      {shift && <form className="mt-2 flex flex-col gap-2" onSubmit={async (e) => {
        e.preventDefault(); const f = e.currentTarget; const v = new FormData(f); const amount = Math.round(Number(v.get('amount')) * 100)
        if (confirm(`Paid ${formatBDT(amount)} from the drawer?`) && await send({ action: 'drawerExpense', item: v.get('item'), amount })) f.reset()
      }}>
        <input name="item" required maxLength={80} placeholder="ড্রয়ার থেকে কী কিনলেন" />
        <input name="amount" type="number" step="0.01" min="0.01" required placeholder="টাকা (৳)" />
        <button className={btn}>Add drawer expense</button>
      </form>}
      {!shift && last && <p className="mt-2 text-sm">Last shift: expected {formatBDT(last.expectedCash)}, counted {formatBDT(last.countedCash)} · <b style={{ color: diff ? '#b91c1c' : '#15803d' }}>{diff === 0 ? 'Matched' : `${diff < 0 ? 'Short' : 'Over'} ${formatBDT(Math.abs(diff))}`}</b></p>}
    </section>
  )
}
