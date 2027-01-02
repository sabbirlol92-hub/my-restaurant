'use client'
import { useEffect, useRef, useState } from 'react'
import useSWR from 'swr'
import { Bookings } from '@/components/bookings'
import { api, fetcher } from '@/lib/api-client'
import { useChime, useRealtime } from '@/lib/realtime-client'
import { formatBDT } from '@/lib/money'
import { can, type Permission } from '@/lib/rbac'
import { useRole } from '@/lib/use-role'

const since = (iso: string) => { const m = Math.max(0, Math.floor((Date.now() - Date.parse(iso)) / 60000)); return m < 60 ? `${m} min` : `${Math.floor(m / 60)}h ${m % 60}m` }

type Data = { map: { id: string; number: number; zone: string; sessions: { id: string; startedAt: string; bill: { status: string; total: number } | null }[] }[]; autoAccept: boolean; alerts: { id: string; type: string; message: string }[]; tables: { id: string; table: { number: number }; bill: { total: number } | null }[]
  orders: { id: string; orderNumber: number; status: string; mode: string; tableNumber: number | null }[]; payments: { id: string; billNumber: number; total: number; trxId: string }[] }

export default function Floor() {
  const { data, error, mutate } = useSWR<Data>('/api/staff/floor', fetcher, { refreshInterval: 5000 })
  const chime = useChime()
  const seen = useRef<Set<string> | null>(null)
  const [ready, setReady] = useState('')
  useEffect(() => {
    if (!data) return
    const now = data.orders.filter((o) => o.status === 'READY')
    const fresh = seen.current ? now.filter((o) => !seen.current!.has(o.id)) : []
    seen.current = new Set(now.map((o) => o.id))
    if (fresh.length) { setReady(fresh.map((o) => `#${o.orderNumber}${o.tableNumber ? ` Table ${o.tableNumber}` : ''}`).join(', ')); chime.play(); navigator.vibrate?.(300) }
  }, [data])
  const { role } = useRole()
  const needs: Record<string, Permission> = { approve: 'alerts.manage', resolve: 'alerts.manage', served: 'alerts.manage', accept: 'orders.manage', reject: 'orders.manage', rejectPayment: 'billing.verify', cashClose: 'billing.verify', release: 'tables.force_release', autoOn: 'settings.manage', autoOff: 'settings.manage' }
  useRealtime(['rq-ops'], (_, p) => { if (p.sound) chime.play(); void mutate() })
  const Btn = ({ action, id, label }: { action: string; id: string; label: string }) => !role || !can(role, needs[action]) ? null : (
    <button className="rounded-full border px-3 py-1 text-sm" onClick={() => { if (confirm(`${label}?`)) api('/api/staff/floor', { body: { action, id } }).catch((e) => alert(e.message)).finally(() => mutate()) }}>{label}</button>
  )
  const row = 'mb-2 flex flex-wrap items-center gap-2 rounded-xl border bg-card p-3'
  return (
    <main className="mx-auto max-w-xl p-4">
      <h1 className="text-2xl font-bold">Floor</h1>
      {ready && <button role="status" className="fixed inset-x-4 top-4 z-30 rounded-xl bg-green-700 p-3 font-bold text-white" onClick={() => setReady('')}>🔔 খাবার তৈরি: {ready} ✕</button>}
      <p className="my-2 flex gap-4"><button onClick={chime.enabled ? chime.disable : chime.enable}>{chime.enabled ? '🔔 Sound on' : '🔕 Turn sound on'}</button></p>
      {error && <p role="alert">{error.message}</p>}
      <Bookings />
      <h2 className="mt-4 font-bold">Table map</h2>
      <div className="grid grid-cols-3 gap-2 sm:grid-cols-4">
        {data?.map.map((t) => {
          const s = t.sessions[0]
          const paid = s?.bill?.status === 'PAID'
          const canFree = !!s && (paid || !s.bill?.total) && !!role && can(role, 'tables.close')
          return (
            <div key={t.id} className="rounded-xl p-3 text-center text-white" style={{ background: s ? '#b91c1c' : '#15803d' }}>
              <b className="block text-lg">{t.zone.toLowerCase() === 'room' ? 'Room' : 'T'} {t.number}</b>
              <span className="block text-xs">{s ? `${since(s.startedAt)}${paid ? ' · Paid ✓' : ''}` : 'Free'}</span>
              {canFree && <button className="mt-1 rounded-full border px-2 py-1 text-xs font-bold" onClick={() => { if (confirm(`Free table ${t.number}?`)) api('/api/staff/cashier', { body: { action: 'free', sessionId: s.id } }).catch((e) => alert(e.message)).finally(() => mutate()) }}>Free table</button>}
            </div>
          )
        })}
      </div>
      <h2 className="mt-4 font-bold">Alerts</h2>
      {data?.alerts.map((a) => <div key={a.id} className={row}><span className="flex-1">{a.message}</span>{a.type === 'JOIN_REQUEST' && <Btn action="approve" id={a.id} label="Approve" />}<Btn action="resolve" id={a.id} label="Done" /></div>)}
      <h2 className="mt-4 font-bold">Orders</h2>
      {data && <div className={row}><span className="flex-1">QR orders: {data.autoAccept ? 'accepted automatically' : 'wait for Accept'}</span><Btn action={data.autoAccept ? 'autoOff' : 'autoOn'} id="1" label={data.autoAccept ? 'Ask me first' : 'Auto accept'} /></div>}
      {data?.orders.map((o) => <div key={o.id} className={row}><span className="flex-1">#{o.orderNumber} {o.tableNumber ? `Table ${o.tableNumber}` : o.mode} ({o.status})</span>{o.status === 'READY' ? o.mode === 'DINE_IN' && <Btn action="served" id={o.id} label="Served" /> : <>{o.status === 'PLACED' && <Btn action="accept" id={o.id} label="Accept" />}<Btn action="reject" id={o.id} label="Reject" /></>}</div>)}
      {role && can(role, 'billing.verify') && <h2 className="mt-4 font-bold">Wallet payments</h2>}
      {role && can(role, 'billing.verify') && data?.payments.map((p) => <div key={p.id} className={row}><span className="flex-1">Bill #{p.billNumber} {formatBDT(p.total)} {p.trxId}</span><Btn action="rejectPayment" id={p.id} label="Reject TrxID" /></div>)}
      <h2 className="mt-4 font-bold">Occupied tables</h2>
      {data?.tables.map((t) => <div key={t.id} className={row}><span className="flex-1">Table {t.table.number}: {formatBDT(t.bill?.total ?? 0)}</span><Btn action="cashClose" id={t.id} label="Cash paid, close" /><Btn action="release" id={t.id} label="Force release" /></div>)}
    </main>
  )
}
