'use client'
import useSWR from 'swr'
import { api, fetcher } from '@/lib/api-client'
import { useChime, useRealtime } from '@/lib/realtime-client'
import { formatBDT } from '@/lib/money'
import { can, type Permission } from '@/lib/rbac'
import { useRole } from '@/lib/use-role'

type Data = { autoAccept: boolean; alerts: { id: string; type: string; message: string }[]; tables: { id: string; table: { number: number }; bill: { total: number } | null }[]
  orders: { id: string; orderNumber: number; status: string; mode: string; tableNumber: number | null }[]; payments: { id: string; billNumber: number; total: number; trxId: string }[] }

export default function Floor() {
  const { data, error, mutate } = useSWR<Data>('/api/staff/floor', fetcher, { refreshInterval: 5000 })
  const chime = useChime()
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
      <p className="my-2 flex gap-4"><button onClick={chime.enabled ? chime.disable : chime.enable}>{chime.enabled ? '🔔 Sound on' : '🔕 Turn sound on'}</button></p>
      {error && <p role="alert">{error.message}</p>}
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
