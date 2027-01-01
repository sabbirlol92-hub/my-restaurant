'use client'
import { useState } from 'react'
import useSWR from 'swr'
import { api, fetcher } from '@/lib/api-client'
import { formatBDT } from '@/lib/money'
import { printReceipt } from '@/lib/print-receipt'
import type { MenuChoice } from '@/components/admin-order-form'

type Item = MenuChoice & { imageUrl: string | null }
type Line = { key: string; itemId: string; optionIds: string[]; label: string; unit: number; qty: number }
type Done = { bill: Parameters<typeof printReceipt>[0]; paidWith?: string }

export default function Takeaway() {
  const { data, error } = useSWR<{ items: Item[]; restaurant: Parameters<typeof printReceipt>[1] }>('/api/staff/board', fetcher, { refreshInterval: 30000 })
  const [lines, setLines] = useState<Line[]>([])
  const [choosing, setChoosing] = useState<Item>()
  const [picked, setPicked] = useState<string[]>([])
  const [search, setSearch] = useState('')
  const [name, setName] = useState('')
  const [note, setNote] = useState('')
  const [method, setMethod] = useState('CASH')
  const [busy, setBusy] = useState(false)
  const [done, setDone] = useState<Done>()

  function add(item: Item, optionIds: string[]) {
    const options = item.modifierGroups.flatMap((g) => g.options).filter((o) => optionIds.includes(o.id))
    const key = [item.id, ...[...optionIds].sort()].join()
    setLines((all) => all.some((l) => l.key === key)
      ? all.map((l) => (l.key === key ? { ...l, qty: Math.min(20, l.qty + 1) } : l))
      : [...all, { key, itemId: item.id, optionIds, qty: 1, label: [item.name, ...options.map((o) => o.name)].join(', '), unit: item.price + options.reduce((s, o) => s + o.price, 0) }])
    setChoosing(undefined); setPicked([]); setDone(undefined)
  }
  const setQty = (key: string, qty: number) => setLines(qty < 1 ? lines.filter((l) => l.key !== key) : lines.map((l) => (l.key === key ? { ...l, qty: Math.min(20, qty) } : l)))

  async function place(paid: boolean) {
    setBusy(true)
    try {
      const out = await api<{ bill: Done['bill'] }>('/api/staff/board', { body: { action: 'takeaway', name, note, method, paid, lines: lines.map(({ itemId, optionIds, qty }) => ({ itemId, optionIds, qty })) } })
      setDone({ bill: out.bill, paidWith: paid ? method : undefined })
      setLines([]); setName(''); setNote(''); setMethod('CASH')
    } catch (e) { alert((e as Error).message) }
    setBusy(false)
  }

  if (error) return <p className="p-4">{error.message}</p>
  if (!data) return <p className="p-4">Loading…</p>
  const missing = choosing?.modifierGroups.some((g) => g.options.filter((o) => picked.includes(o.id)).length < g.minSelect)
  return (
    <main className="wide grid items-start gap-6 md:grid-cols-[1fr_22rem]">
      <div>
        <h1>Takeaway</h1>
        <input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search items" aria-label="Search items" className="mb-3 w-full" />
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          {data.items.filter((i) => i.name.toLowerCase().includes(search.toLowerCase())).map((i) => (
            <button key={i.id} className="overflow-hidden rounded-xl border text-left" onClick={() => { if (i.modifierGroups.length) { setChoosing(i); setPicked([]) } else add(i, []) }}>
              {i.imageUrl && <img src={i.imageUrl} alt="" className="aspect-[4/3] w-full object-cover" />}
              <span className="block p-2 font-bold">{i.name}<span className="block text-sm text-green-800">{formatBDT(i.price)}</span></span>
            </button>
          ))}
        </div>
      </div>
      <aside className="rounded-2xl border p-4 md:sticky md:top-24">
        <b className="text-lg">Current order</b>
        {done && (
          <div role="status" className="my-3 rounded-xl bg-green-100 p-3 text-green-900">
            <p className="font-bold">Bill #{done.bill.billNumber} sent to kitchen · {formatBDT(done.bill.total)}</p>
            <button className="mt-2 w-full rounded-lg bg-green-800 p-3 font-bold text-white" onClick={() => printReceipt(done.bill, data.restaurant, done.paidWith)}>🖨️ Print invoice</button>
          </div>
        )}
        {!lines.length && !done && <p className="py-4 text-sm opacity-60">Tap an item to add it.</p>}
        {lines.map((l) => (
          <div key={l.key} className="flex items-center gap-2 border-b py-2 text-sm">
            <span className="flex-1">{l.label}<span className="block opacity-60">{formatBDT(l.unit * l.qty)}</span></span>
            <button aria-label="Less" className="size-8 rounded-lg border" onClick={() => setQty(l.key, l.qty - 1)}>−</button>{l.qty}
            <button aria-label="More" className="size-8 rounded-lg border" onClick={() => setQty(l.key, l.qty + 1)}>+</button>
          </div>
        ))}
        {lines.length > 0 && (
          <div className="mt-3 space-y-2">
            <input value={name} onChange={(e) => setName(e.target.value)} maxLength={80} placeholder="Customer name (optional)" className="w-full" />
            <input value={note} onChange={(e) => setNote(e.target.value)} maxLength={300} placeholder="Note for kitchen" className="w-full" />
            <select value={method} onChange={(e) => setMethod(e.target.value)} aria-label="Payment method" className="w-full">{['CASH', 'BKASH', 'NAGAD', 'ROCKET'].map((m) => <option key={m}>{m}</option>)}</select>
            <p className="font-bold">Subtotal {formatBDT(lines.reduce((s, l) => s + l.unit * l.qty, 0))} <span className="text-xs font-normal opacity-60">+ VAT/charges on invoice</span></p>
            <button disabled={busy} className="w-full rounded-lg bg-brand p-3 font-bold text-brand-foreground disabled:opacity-50" onClick={() => void place(true)}>Payment received · Place order</button>
            <button disabled={busy} className="w-full rounded-lg border p-2 text-sm font-bold disabled:opacity-50" onClick={() => void place(false)}>Pay later</button>
          </div>
        )}
      </aside>
      {choosing && (
        <div role="dialog" aria-modal="true" aria-label={choosing.name} className="fixed inset-0 z-40 flex items-center justify-center bg-black/50 p-3">
          <div className="max-h-full w-full max-w-sm space-y-3 overflow-y-auto rounded-2xl bg-white p-4">
            <b>{choosing.name}</b>
            {choosing.modifierGroups.map((g) => (
              <div key={g.id} className="flex flex-wrap gap-2"><span className="w-full text-sm">{g.name}</span>
                {g.options.map((o) => <button key={o.id} aria-pressed={picked.includes(o.id)} className="rounded-lg border px-3 py-1.5 text-sm" onClick={() => {
                  if (picked.includes(o.id)) return setPicked(picked.filter((x) => x !== o.id))
                  const inGroup = picked.filter((x) => g.options.some((y) => y.id === x))
                  setPicked([...picked.filter((x) => inGroup.length < g.maxSelect || x !== inGroup[0]), o.id])
                }}>{o.name}{o.price > 0 && ` +${formatBDT(o.price)}`}</button>)}
              </div>
            ))}
            <button disabled={missing} className="w-full rounded-lg bg-brand p-3 font-bold text-brand-foreground disabled:opacity-50" onClick={() => add(choosing, picked)}>Add</button>
            <button className="w-full p-2" onClick={() => setChoosing(undefined)}>Cancel</button>
          </div>
        </div>
      )}
    </main>
  )
}
