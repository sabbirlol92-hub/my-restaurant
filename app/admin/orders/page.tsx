'use client'
import { useEffect, useRef, useState } from 'react'
import useSWR from 'swr'
import { OrderForm } from '@/components/admin-order-form'
import { api, fetcher } from '@/lib/api-client'
import { formatBDT } from '@/lib/money'
import { can } from '@/lib/rbac'
import { useRole } from '@/lib/use-role'
import { printReceipt } from '@/lib/print-receipt'
import { printKot } from '@/lib/print-kot'
import { useChime, useRealtime } from '@/lib/realtime-client'

const tabs = ['All', 'New', 'Preparing', 'Ready', 'Served', 'Unpaid', 'Platform', 'Messages', 'Open bills', 'Front desk']
const match: Record<string, (o: any) => boolean> = { All: () => true, New: (o) => o.status === 'PLACED' || o.status === 'ACCEPTED', Preparing: (o) => o.status === 'PREPARING', Ready: (o) => o.status === 'READY', Served: (o) => o.status === 'SERVED' || o.status === 'COMPLETED', Unpaid: (o) => !['PAID', 'VOID', 'REFUNDED'].includes(o.bill.status) && o.status !== 'REJECTED' && o.status !== 'CANCELLED', Platform: (o) => o.mode !== 'DINE_IN' }
const next: Record<string, [string, string]> = { PLACED: ['ACCEPTED', 'Accept'], ACCEPTED: ['PREPARING', 'Start preparing'], PREPARING: ['READY', 'Ready'], READY: ['SERVED', 'Served'] }
const btn = 'rounded-lg border px-3 py-1.5 text-sm font-bold'
const unread = (c: any) => c.messages.filter((m: any) => m.sender === 'CUSTOMER' && !m.readAt).length

export default function Board() {
  const { data, error, mutate } = useSWR<any>('/api/staff/board', fetcher, { refreshInterval: 5000 })
  const [tab, setTab] = useState('All')
  const [form, setForm] = useState<'table' | 'platform'>()
  const [toast, setToast] = useState('')
  const chime = useChime()
  const { role } = useRole()
  useRealtime(['rq-ops'], () => void mutate())
  const seen = useRef<Set<string> | null>(null)
  useEffect(() => {
    if (!data) return
    const now: [string, string][] = [
      ...data.orders.map((o: any) => [o.id, `New order #${o.orderNumber}`]),
      ...data.alerts.map((a: any) => [a.id, a.message]),
      ...data.chats.flatMap((c: any) => c.messages.filter((m: any) => m.sender === 'CUSTOMER').map((m: any) => [m.id, `New message: ${m.body}`])),
    ]
    const fresh = seen.current ? now.filter(([id]) => !seen.current!.has(id)) : []
    if (fresh.length) { setToast(fresh[0][1]); chime.play() }
    seen.current = new Set([...(seen.current ?? []), ...now.map(([id]) => id)])
  }, [data])
  useEffect(() => {
    if (!toast) return
    const id = setTimeout(() => setToast(''), 5000)
    return () => clearTimeout(id)
  }, [toast])

  const send = (body: object, url = '/api/staff/board') => api(url, { body }).then(() => mutate()).then(() => true).catch((e: Error) => { alert(e.message); return false })
  if (error) return <p className="p-4">{error.message} <a className="underline" href="/admin/login">Sign in</a></p>
  if (!data) return <p className="p-4">Loading…</p>
  const count = (t: string) => match[t] && t !== 'All' ? data.orders.filter(match[t]).length : t === 'Messages' ? data.chats.filter(unread).length : t === 'Open bills' ? data.openBills.length : 0

  return (
    <main className="p-4">
      <h1>Orders</h1>
      {toast && <button role="status" onClick={() => setToast('')} className="fixed right-4 top-4 z-40 max-w-xs rounded-xl bg-green-700 p-3 text-left text-sm font-bold text-white shadow-lg">🔔 {toast} ✕</button>}
      {form && <OrderForm kind={form} items={data.items} tables={data.tables} onSend={(b) => send(b)} onClose={() => setForm(undefined)} />}
      <div className="flex flex-wrap gap-2">
        {role && can(role, 'settings.manage') && <button className="rounded-lg px-3 py-1.5 text-sm font-bold text-white" style={{ background: data.accepting ? '#15803d' : '#b91c1c' }} onClick={() => void send({ action: 'accepting', value: !data.accepting })}>{data.accepting ? 'Accepting orders' : 'Orders closed'}</button>}
        <button className={btn} onClick={() => setForm('table')}>+ New order</button>
        <button className={btn} onClick={() => setForm('platform')}>🛵 Platform order</button>
        <button className={btn} aria-pressed={chime.enabled} onClick={chime.enabled ? chime.disable : chime.enable}>{chime.enabled ? '🔔 Sound on' : '🔕 Sound off'}</button>
      </div>
      {data.alerts.length > 0 && (
        <section className="mt-3 rounded-xl border p-3">
          <b>Guest requests · {data.alerts.length}</b>
          {data.alerts.map((a: any) => (
            <div key={a.id} className="mt-2 flex items-center gap-2 text-sm"><span className="flex-1">{a.message}</span>
              {a.type === 'JOIN_REQUEST' && <button className={btn} onClick={() => void send({ action: 'approve', id: a.id }, '/api/staff/floor')}>Approve</button>}
              {a.type === 'BILL_REQUEST' && <button className={btn} onClick={() => setTab('Open bills')}>Open bill</button>}
              <button className={btn} onClick={() => void send({ action: 'resolve', id: a.id }, '/api/staff/floor')}>Done</button>
            </div>
          ))}
        </section>
      )}
      <div className="my-3 flex gap-2 overflow-x-auto">{tabs.map((t) => <button key={t} aria-pressed={tab === t} className={`${btn} whitespace-nowrap`} onClick={() => setTab(t)}>{t}{count(t) > 0 && ` (${count(t)})`}</button>)}</div>
      {match[tab] && !data.orders.some(match[tab]) && <p className="py-8 text-center opacity-60">No orders here right now.</p>}
      {match[tab] && data.orders.filter(match[tab]).map((o: any) => {
        const sameBill = data.orders.filter((x: any) => x.bill.id === o.bill.id).sort((a: any, b: any) => a.orderNumber - b.orderNumber)
        const nth = sameBill.findIndex((x: any) => x.id === o.id) + 1
        return (
          <div key={o.id} className="mb-3 rounded-xl border p-3">
            <b>{o.tableNumber ? `Table ${o.tableNumber}` : `${o.bill.deliveryNotes ?? o.mode} · ${o.bill.customerName ?? ''}`} · #{o.orderNumber} · {o.status}</b>
            {nth > 1 && <span className="ml-2 text-xs font-bold text-green-700">REPEAT · ORDER {nth}</span>}
            {o.bill.customerPhone && <p className="text-sm"><a href={`tel:${o.bill.customerPhone}`}>{o.bill.customerPhone}</a></p>}
            {o.items.map((i: any) => <p key={i.id} className="text-sm">{i.qty}× {i.name} <span className="opacity-60">{(i.modifiers ?? []).map((m: any) => m.name).join(', ')}</span></p>)}
            {o.note && <p className="text-sm">📝 {o.note}</p>}
            <p className="font-bold">Bill {formatBDT(o.bill.total)} · {o.bill.status}</p>
            <div className="mt-2 flex flex-wrap gap-2">
              {next[o.status] && (o.status !== 'READY' || o.mode === 'DINE_IN') && <button className={btn} onClick={() => void send({ action: 'status', id: o.id, status: next[o.status][0] })}>{next[o.status][1]}</button>}
              {o.status === 'PLACED' && <button className={`${btn} text-red-700`} onClick={() => { if (confirm('Decline this order?')) void send({ action: 'status', id: o.id, status: 'REJECTED' }) }}>Decline</button>}
              {match.Unpaid(o) && <button className={`${btn} text-green-700`} onClick={() => { const method = o.bill.paymentMethod ?? 'CASH'; if (confirm(`Received ${formatBDT(o.bill.total)} by ${method}?`)) void send({ action: 'paid', id: o.bill.id, method, expected: o.bill.total }) }}>Paid</button>}
              <button className={btn} onClick={() => printKot(o.tableNumber ? `Table ${o.tableNumber} · #${o.orderNumber}` : `${o.mode} · #${o.orderNumber}`, o.items.map((i: any) => ({ qty: i.qty, label: [i.name, ...(i.modifiers ?? []).map((m: any) => m.name), i.notes].filter(Boolean).join(', ') })), o.note ?? '')}>KOT</button>
            </div>
          </div>
        )
      })}
      {tab === 'Messages' && data.chats.map((c: any) => (
        <div key={c.id} className="mb-3 rounded-xl border p-3">
          <b>{c.bill.tableNumber ? `Table ${c.bill.tableNumber}` : `Bill #${c.bill.billNumber}`}</b>
          {unread(c) > 0 && <><span className="ml-2 text-xs font-bold text-red-700">{unread(c)} NEW</span> <button className="text-xs underline" onClick={() => void send({ action: 'read', id: c.id })}>Mark read</button></>}
          {[...c.messages].reverse().map((m: any) => <p key={m.id} className={m.sender === 'STAFF' ? 'text-right' : ''}>{m.body}</p>)}
          <form className="mt-2 flex gap-2" onSubmit={async (e) => { e.preventDefault(); const f = e.currentTarget; if (await send({ action: 'reply', id: c.id, body: new FormData(f).get('body') })) f.reset() }}><input name="body" required placeholder="Reply" className="min-w-0 flex-1" /><button className={btn}>Send</button></form>
        </div>
      ))}
      {tab === 'Open bills' && (data.openBills.length ? data.openBills.map((b: any) => <OpenBill key={b.id} bill={b} restaurant={data.restaurant} send={send} />) : <p className="py-8 text-center opacity-60">No open bills.</p>)}
      {tab === 'Front desk' && (data.rooms.length ? data.rooms.map((r: any) => <p key={r.id} className="border-b py-2">Room {r.number}: {r.sessions.length ? `Occupied · ${formatBDT(r.sessions[0].bill?.total ?? 0)}` : 'Free'}</p>) : <p>To add a room, go to Table QR and set Area to “Room”.</p>)}
    </main>
  )
}

function OpenBill({ bill, restaurant, send }: { bill: any; restaurant: any; send: (body: object) => Promise<boolean> }) {
  const [method, setMethod] = useState<string>(bill.paymentMethod ?? 'CASH')
  return (
    <div className="mb-3 rounded-xl border p-3">
      <b>{bill.tableNumber ? `Table ${bill.tableNumber}` : `${bill.deliveryNotes ?? bill.mode} · ${bill.customerName ?? ''}`} · Bill #{bill.billNumber}</b>
      {bill.orders.flatMap((o: any) => o.items).map((i: any) => <div key={i.id} className="flex justify-between text-sm"><span>{i.qty}× {i.name}</span><span>{formatBDT(i.lineTotal)}</span></div>)}
      <p className="font-bold">Total {formatBDT(bill.total)} <span className="text-xs font-normal opacity-60">(incl. VAT and charges)</span></p>
      {bill.trxId && <p className="text-sm">{bill.paymentMethod} TrxID {bill.trxId} from {bill.senderNumber}. Check it in your wallet app first.</p>}
      <div className="mt-2 flex flex-wrap gap-2">
        <select value={method} onChange={(e) => setMethod(e.target.value)} aria-label="Payment method">{['CASH', 'BKASH', 'NAGAD', 'ROCKET'].map((m) => <option key={m}>{m}</option>)}</select>
        <button className={`${btn} text-green-700`} onClick={() => { if (confirm(`Received ${formatBDT(bill.total)} by ${method}?`)) void send({ action: 'paid', id: bill.id, method, expected: bill.total }) }}>Checkout / Done</button>
        <button className={btn} onClick={() => printReceipt(bill, restaurant)}>Print bill</button>
      </div>
    </div>
  )
}
