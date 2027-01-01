'use client'
import useSWR from 'swr'
import { api, fetcher } from '@/lib/api-client'
import { formatBDT } from '@/lib/money'

type Order = { id: string; orderNumber: number; mode: string; status: string; items: { id: string; name: string; qty: number }[]
  bill: { customerName: string | null; customerPhone: string | null; address: string | null; total: number; status: string; paymentMethod: string | null } }

export default function Online() {
  const { data, error, mutate } = useSWR<Order[]>('/api/staff/online', fetcher, { refreshInterval: 5000 })
  const { data: admin, mutate: reload } = useSWR<{ settings: { onlineOrderingEnabled: boolean } }>('/api/admin', fetcher)
  const on = admin?.settings.onlineOrderingEnabled
  return (
    <main className="mx-auto max-w-xl p-4">
      <h1 className="mb-1 text-2xl font-bold">Online orders</h1>
      {admin && (
        <div className="mb-4 flex items-center justify-between rounded-lg border p-4">
          <p className="font-bold">Online ordering is {on ? 'on' : 'off'}<br /><span className="text-sm font-normal">Table QR orders are not affected</span></p>
          <button className={`rounded-full px-4 py-2 font-bold text-white ${on ? 'bg-red-700' : 'bg-green-700'}`} onClick={() => api('/api/admin', { body: { action: 'wallets', onlineOrderingEnabled: !on } }).then(() => reload()).catch((e) => alert(e.message))}>
            {on ? 'Turn off' : 'Turn on'}
          </button>
        </div>
      )}
      {error && <p role="alert">{error.message}</p>}
      {data?.length === 0 && <p>No online orders.</p>}
      {data?.map((o) => (
        <div key={o.id} className="mb-3 rounded-lg border p-4">
          <p className="font-bold">#{o.orderNumber} {o.mode} — {o.status}</p>
          <p>{o.bill.customerName} <a className="underline" href={`tel:${o.bill.customerPhone}`}>{o.bill.customerPhone}</a><br />{o.bill.address}</p>
          <p className="text-sm">{o.items.map((i) => `${i.qty}× ${i.name}`).join(', ')}</p>
          <p className="text-sm">{formatBDT(o.bill.total)} {o.bill.paymentMethod} ({o.bill.status})</p>
          {['READY', 'OUT_FOR_DELIVERY', 'READY_FOR_PICKUP'].includes(o.status) && (
            <button className="mt-2 rounded bg-brand px-4 py-2 text-brand-foreground" onClick={() => api('/api/staff/online', { body: { id: o.id } }).catch((e) => alert(e.message)).finally(() => mutate())}>
              {o.status !== 'READY' ? 'Completed' : o.mode === 'DELIVERY' ? 'Send out' : 'Ready for pickup'}
            </button>
          )}
        </div>
      ))}
    </main>
  )
}
