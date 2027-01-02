'use client'
import useSWR from 'swr'
import { api, fetcher } from '@/lib/api-client'

export default function Stock() {
  const { data, error, mutate } = useSWR<any[]>('/api/admin/ingredients', fetcher)
  const send = (body: object) => api('/api/admin/ingredients', { body }).then(() => mutate()).then(() => true).catch((e: Error) => { alert(e.message); return false })
  const move = (i: any, sign: number) => { const n = Number(prompt(`${i.name}: কত ${i.unit}?`)); if (n > 0) void send({ id: i.id, change: sign * n }) }
  return (
    <main className="mx-auto max-w-xl p-4">
      <h1>কাঁচামালের স্টক</h1>
      {error && <p role="alert">{error.message}</p>}
      <form className="mb-3 flex flex-col gap-2" onSubmit={async (e) => {
        e.preventDefault(); const f = e.currentTarget; const v = new FormData(f)
        if (await send({ name: v.get('name'), unit: v.get('unit'), qty: Number(v.get('qty')), lowAt: Number(v.get('lowAt')) })) f.reset()
      }}>
        <input name="name" required placeholder="নাম (চাল, মুরগি, তেল)" />
        <input name="unit" required placeholder="একক (কেজি, লিটার)" />
        <input name="qty" type="number" min="0" step="any" required placeholder="এখন কতটা আছে" />
        <input name="lowAt" type="number" min="0" step="any" required placeholder="কততে নামলে সতর্ক করবে" />
        <button className="rounded-lg bg-brand p-3 font-bold text-brand-foreground">যোগ করুন</button>
      </form>
      {data?.map((i) => (
        <div key={i.id} className="mb-2 flex flex-wrap items-center gap-2 rounded-lg border p-3">
          <span className={`flex-1 font-bold ${i.qty <= i.lowAt ? 'text-red-700' : ''}`}>{i.qty <= i.lowAt && '⚠️ '}{i.name}: {Math.round(i.qty * 100) / 100} {i.unit}</span>
          <button className="rounded border px-3" onClick={() => move(i, 1)}>+ কেনা</button>
          <button className="rounded border px-3" onClick={() => move(i, -1)}>− খরচ</button>
          <button aria-label={`Delete ${i.name}`} onClick={() => { if (confirm(`Delete ${i.name}?`)) void send({ deleteId: i.id }) }}>✕</button>
        </div>
      ))}
    </main>
  )
}
