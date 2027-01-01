'use client'
import useSWR from 'swr'
import { api, fetcher } from '@/lib/api-client'
import { formatBDT } from '@/lib/money'

export default function Expenses() {
  const { data, error, mutate } = useSWR<any>('/api/admin/expenses', fetcher)
  const send = (body: object) => api('/api/admin/expenses', { body }).then(() => mutate()).then(() => true).catch((e: Error) => { alert(e.message); return false })
  if (error) return <p className="p-4">{error.message}</p>
  if (!data) return <p className="p-4">Loading…</p>
  return (
    <main className="mx-auto max-w-xl p-4">
      <h1>খরচ ও লাভ (এই মাস)</h1>
      {([['বিক্রি', data.sales], ['VAT', data.vat], ['খরচ', data.cost], ['লাভ', data.profit]] as const).map(([k, v]) => <p key={k} className="flex justify-between font-bold"><span>{k}</span><span>{formatBDT(v)}</span></p>)}
      <form className="my-3 flex flex-col gap-2" onSubmit={async (e) => {
        e.preventDefault(); const f = e.currentTarget; const v = new FormData(f)
        if (await send({ item: v.get('item'), quantity: v.get('quantity'), amount: Math.round(Number(v.get('amount')) * 100) })) f.reset()
      }}>
        <input name="item" required maxLength={80} placeholder="কী কিনলেন (চাল, মুরগি, গ্যাস…)" className="rounded-lg border p-2" />
        <input name="quantity" maxLength={40} placeholder="পরিমাণ (যেমন ১০ কেজি)" className="rounded-lg border p-2" />
        <input name="amount" type="number" inputMode="decimal" min="0.01" step="0.01" required placeholder="টাকা (৳)" className="rounded-lg border p-2" />
        <button className="rounded-lg bg-brand p-3 font-bold text-brand-foreground">খরচ যোগ করুন</button>
      </form>
      {data.list.map((x: any) => <div key={x.id} className="flex justify-between border-b py-1 text-sm"><span>{new Date(x.createdAt).toLocaleDateString()} · {x.item} {x.quantity}</span><span>{formatBDT(x.amount)} <button aria-label={`Delete ${x.item}`} className="ml-2 text-red-700" onClick={() => { if (confirm(`Delete ${x.item}?`)) void send({ deleteId: x.id }) }}>✕</button></span></div>)}
    </main>
  )
}
