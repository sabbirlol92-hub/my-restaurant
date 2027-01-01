'use client'
import { useState } from 'react'
import { formatBDT } from '@/lib/money'

export type MenuChoice = { id: string; name: string; price: number; modifierGroups: { id: string; name: string; minSelect: number; maxSelect: number; options: { id: string; name: string; price: number }[] }[] }
type Line = { itemId: string; optionIds: string[]; qty: number; label: string; unit: number }

const sources = ['Own website', 'Phone', 'Foodpanda', 'Pathao Food', 'Other']
const btn = 'rounded-lg border px-3 py-1.5 text-sm font-bold'

/** Staff order entry: a table order, or a phone / delivery-platform order. */
export function OrderForm({ kind, items, tables, onSend, onClose, tableId }: {
  tableId?: string
  kind: 'table' | 'platform'; items: MenuChoice[]; tables: { id: string; number: number; zone: string }[]
  onSend: (body: object) => Promise<boolean>; onClose: () => void
}) {
  const [source, setSource] = useState(sources[0])
  const [itemId, setItemId] = useState('')
  const [picked, setPicked] = useState<string[]>([])
  const [lines, setLines] = useState<Line[]>([])
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const item = items.find((i) => i.id === itemId)

  function add() {
    if (!item) return
    const missing = item.modifierGroups.find((g) => g.options.filter((o) => picked.includes(o.id)).length < g.minSelect)
    if (missing) return setError(`Please choose ${missing.name}`)
    const options = item.modifierGroups.flatMap((g) => g.options).filter((o) => picked.includes(o.id))
    setLines([...lines, { itemId: item.id, optionIds: picked, qty: 1, label: [item.name, ...options.map((o) => o.name)].join(', '), unit: item.price + options.reduce((s, o) => s + o.price, 0) }])
    setItemId(''); setPicked([]); setError('')
  }
  const setQty = (n: number, qty: number) => setLines(qty < 1 ? lines.filter((_, x) => x !== n) : lines.map((l, x) => (x === n ? { ...l, qty: Math.min(20, qty) } : l)))

  return (
    <div role="dialog" aria-modal="true" aria-label={kind === 'table' ? 'New table order' : 'Platform order'} className="fixed inset-0 z-30 flex items-center justify-center bg-black/50 p-3">
      <form className="flex max-h-full w-full max-w-md flex-col gap-2 overflow-y-auto rounded-2xl bg-white p-4" onSubmit={async (e) => {
        e.preventDefault()
        if (!lines.length) return setError('Add at least one item')
        const v = Object.fromEntries(new FormData(e.currentTarget)) as Record<string, string>
        setBusy(true)
        const ok = await onSend({ ...v, action: kind === 'table' ? 'tableOrder' : 'manual', ...(kind === 'platform' ? { source } : {}), lines: lines.map(({ itemId, optionIds, qty }) => ({ itemId, optionIds, qty })) })
        setBusy(false)
        if (ok) onClose()
      }}>
        <div className="flex justify-between"><b>{kind === 'table' ? 'New table order' : 'Platform order'}</b><button type="button" aria-label="Close" onClick={onClose}>✕</button></div>
        {kind === 'table' ? (
          <select name="tableId" required defaultValue={tableId ?? ''}><option value="" disabled>Choose table</option>{tables.map((t) => <option key={t.id} value={t.id}>{t.zone} · {t.number}</option>)}</select>
        ) : (<>
          <div className="flex flex-wrap gap-2">{sources.map((s) => <button key={s} type="button" aria-pressed={source === s} className={btn} onClick={() => setSource(s)}>{s}</button>)}</div>
          <input name="ref" maxLength={40} placeholder="Platform order no. (optional)" />
          <input name="name" required maxLength={80} placeholder="Customer name" />
        </>)}
        <input name="note" maxLength={300} placeholder="Note for kitchen, e.g. no onion" />
        <select value={itemId} onChange={(e) => { setItemId(e.target.value); setPicked([]); setError('') }}><option value="">Add item from menu…</option>{items.map((i) => <option key={i.id} value={i.id}>{i.name} · {formatBDT(i.price)}</option>)}</select>
        {item && (<>
          {item.modifierGroups.map((g) => (
            <div key={g.id} className="flex flex-wrap gap-2 text-sm"><span>{g.name}:</span>
              {g.options.map((o) => <label key={o.id}><input type="checkbox" checked={picked.includes(o.id)} onChange={() => {
                if (picked.includes(o.id)) return setPicked(picked.filter((x) => x !== o.id))
                const inGroup = picked.filter((x) => g.options.some((y) => y.id === x))
                setPicked([...picked.filter((x) => inGroup.length < g.maxSelect || x !== inGroup[0]), o.id])
              }} /> {o.name}{o.price > 0 && ` +${formatBDT(o.price)}`}</label>)}
            </div>
          ))}
          <button type="button" className={btn} onClick={add}>Add to order</button>
        </>)}
        {lines.map((l, n) => (
          <div key={n} className="flex items-center gap-2 text-sm"><span className="flex-1">{l.label}</span>
            <button type="button" aria-label="Less" className={btn} onClick={() => setQty(n, l.qty - 1)}>−</button>{l.qty}
            <button type="button" aria-label="More" className={btn} onClick={() => setQty(n, l.qty + 1)}>+</button>
          </div>
        ))}
        <p className="font-bold">Food total {formatBDT(lines.reduce((s, l) => s + l.unit * l.qty, 0))}</p>
        <p role="alert" className="text-sm text-red-700">{error}</p>
        <button disabled={busy} className="rounded-lg bg-brand p-3 font-bold text-brand-foreground disabled:opacity-50">Send to kitchen</button>
      </form>
    </div>
  )
}
