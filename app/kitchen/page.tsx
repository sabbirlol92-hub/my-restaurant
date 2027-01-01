'use client'
import useSWR from 'swr'
import { api, fetcher } from '@/lib/api-client'
import { elapsed, useChime, useNow, useRealtime } from '@/lib/realtime-client'

type Order = { id: string; orderNumber: number; mode: string; tableNumber: number | null; status: 'PLACED' | 'ACCEPTED' | 'PREPARING'; createdAt: string; note: string | null
  items: { id: string; name: string; qty: number; notes: string | null; modifiers: { name: string }[] }[] }
const next = { PLACED: 'Accept', ACCEPTED: 'Start preparing', PREPARING: 'Mark ready' }

export default function Kitchen() {
  const { data, error, mutate } = useSWR<Order[]>('/api/staff/orders', fetcher, { refreshInterval: 5000 })
  const chime = useChime()
  useRealtime(['rq-ops'], (_, p) => { if (p.sound) chime.play(); void mutate() })
  const now = useNow()
  return (
    <main className="dark min-h-screen bg-background p-4 text-foreground">
      <h1 className="mb-4 text-2xl font-bold">Kitchen <button className="text-sm" onClick={chime.enabled ? chime.disable : chime.enable}>{chime.enabled ? '🔔' : '🔕 Sound'}</button></h1>
      {error && <p role="alert">{error.message} <a className="underline" href="/admin/login">Sign in</a></p>}
      {data?.length === 0 && <p>No open tickets.</p>}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {data?.map((o) => (
          <article key={o.id} className="rounded-lg border bg-card p-4">
            <h2 className="flex justify-between text-lg font-bold"><span>#{o.orderNumber} {o.mode === 'DINE_IN' ? `Table ${o.tableNumber}` : o.mode}</span><span>{elapsed(o.createdAt, now)}</span></h2>
            <ul className="my-3 space-y-2">
              {o.items.map((i) => <li key={i.id}><b>{i.qty}×</b> {i.name}<div className="text-sm text-muted-foreground">{[...i.modifiers.map((m) => m.name), i.notes].filter(Boolean).join(', ')}</div></li>)}
            </ul>
            {o.note && <p className="mb-2 text-sm">{o.note}</p>}
            <button className="w-full rounded bg-brand p-3 font-bold text-brand-foreground" onClick={() => api('/api/staff/orders', { body: { action: 'advance', id: o.id, from: o.status } }).finally(() => mutate())}>{next[o.status]}</button>
          </article>
        ))}
      </div>
    </main>
  )
}
