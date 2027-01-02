'use client'
import useSWR from 'swr'
import { useState } from 'react'
import { SoldOut } from '@/components/sold-out'
import { api, fetcher } from '@/lib/api-client'
import { elapsed, useChime, useNow, useRealtime } from '@/lib/realtime-client'

type Order = { id: string; orderNumber: number; mode: string; tableNumber: number | null; status: 'PLACED' | 'ACCEPTED' | 'PREPARING'; createdAt: string; note: string | null
  items: { id: string; name: string; qty: number; notes: string | null; modifiers: { name: string }[] }[] }
const next = { PLACED: 'Accept', ACCEPTED: 'Start preparing', PREPARING: '' }

export default function Kitchen() {
  const { data, error, mutate } = useSWR<Order[]>('/api/staff/orders', fetcher, { refreshInterval: 5000 })
  const chime = useChime()
  useRealtime(['rq-ops'], (_, p) => { if (p.sound) chime.play(); void mutate() })
  const now = useNow()
  const [filter, setFilter] = useState('All')
  const [toast, setToast] = useState('')
  const shown = data?.filter((o) => filter === 'All' || (filter === 'Tables') === (o.mode === 'DINE_IN'))
  const act = (body: object, done?: string) => api('/api/staff/orders', { body }).then(() => { if (done) { setToast(done); setTimeout(() => setToast(''), 3000) } }).catch((e: Error) => alert(e.message)).finally(() => mutate())
  return (
    <main className="wide">
      <h1 className="mb-4 text-2xl font-bold">Kitchen <button className="text-sm" onClick={chime.enabled ? chime.disable : chime.enable}>{chime.enabled ? '🔔' : '🔕 Sound'}</button></h1>
      {error && <p role="alert">{error.message} <a className="underline" href="/admin/login">Sign in</a></p>}
      <div className="mb-4 flex gap-2">{['All', 'Tables', 'Online'].map((x) => <button key={x} aria-pressed={filter === x} onClick={() => setFilter(x)} className={`rounded-full border px-4 py-1 font-bold ${filter === x ? 'bg-brand text-brand-foreground' : ''}`}>{x}</button>)}</div>
      <SoldOut />
      {toast && <p role="status" className="fixed inset-x-4 bottom-4 z-20 rounded-lg bg-green-700 p-3 text-center font-bold text-white">{toast}</p>}
      {shown?.length === 0 && <p>No orders waiting. All caught up!</p>}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {shown?.map((o) => (
          <article key={o.id} className={`rounded-lg border bg-card p-4 ${now - Date.parse(o.createdAt) > 15 * 60_000 ? 'border-4 border-red-600' : ''}`}>
            <h2 className="flex justify-between text-lg font-bold"><span>#{o.orderNumber} {o.mode === 'DINE_IN' ? `Table ${o.tableNumber}` : o.mode}</span><span className={now - Date.parse(o.createdAt) > 15 * 60_000 ? 'text-red-600' : ''}>{elapsed(o.createdAt, now)}</span></h2>
            <ul className="my-3 space-y-2">
              {o.items.map((i) => <li key={i.id}><b>{i.qty}×</b> {i.name}<div className="text-sm text-muted-foreground">{[...i.modifiers.map((m) => m.name), i.notes].filter(Boolean).join(', ')}</div></li>)}
            </ul>
            {o.note && <p className="mb-2 text-sm">{o.note}</p>}
            <div className="flex gap-2">
              {o.status !== 'PREPARING' && <button className="flex-1 rounded bg-brand p-3 font-bold text-brand-foreground" onClick={() => act({ action: 'advance', id: o.id, from: o.status })}>{next[o.status]}</button>}
              {o.status !== 'PLACED' && <button className="flex-1 rounded bg-green-700 p-3 font-bold text-white" onClick={() => act({ action: 'ready', id: o.id }, `Order #${o.orderNumber} is ready. Waiter and guest can see it.`)}>Ready</button>}
            </div>
          </article>
        ))}
      </div>
    </main>
  )
}
