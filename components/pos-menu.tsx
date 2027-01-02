'use client'
import { useState } from 'react'
import type { MenuChoice } from '@/components/admin-order-form'
import { api } from '@/lib/api-client'
import { estimateTotal, formatBDT } from '@/lib/money'
import { CashBox } from '@/components/cash-box'
import { queueOrder } from '@/components/offline-sync'
import { printKot } from '@/lib/print-kot'
import { printReceipt } from '@/lib/print-receipt'

type Item = MenuChoice & { imageUrl: string | null; category: { name: string; sort?: number; imageUrl?: string | null }; combo?: boolean }
type Line = { combo?: Item; itemId: string; optionIds: string[]; qty: number; label: string; unit: number }
const btn = 'rounded-lg border px-3 py-2 text-sm font-bold'
const isDrink = (i: Item) => /drink|beverage|juice|পানীয়/i.test(i.category.name) && !/firni|kheer|dessert|ice ?cream|cake|pudding|sweet|mishti|doi\b|ফিরনি|মিষ্টি|দই/i.test(i.name)
const isFries = (i: Item) => /fries|french fry|ফ্রাইস|ফ্রেঞ্চ ফ্রাই/i.test(i.name)
const isMain = (i: Item) => !i.combo && !isDrink(i) && !isFries(i) && /burger|chicken|বার্গার|চিকেন/i.test(`${i.name} ${i.category.name}`)
// A one-tap meal cannot ask questions, so only items without required add-ons qualify.
const quick = (i: Item) => i.modifierGroups.every((g) => g.minSelect === 0)

/** Cashier order screen: photo menu, add-ons per item, then table or takeaway. */
export function PosMenu({ waiter, embedded, popular = [], items, combos, tables, tableId, restaurant, onDone, onClose }: {
  waiter?: boolean; embedded?: boolean; popular?: string[]; items: Item[]; combos: any[]; tables: { id: string; number: number; zone: string }[]; tableId: string
  restaurant: any; onDone: () => void; onClose: () => void
}) {
  const [cat, setCat] = useState('')
  const [done, setDone] = useState<{ where: string; bill?: any; change?: number; offline?: boolean }>()
  const [item, setItem] = useState<Item>()
  const [picked, setPicked] = useState<string[]>([])
  const [qty, setQty] = useState(1)
  const [lines, setLines] = useState<Line[]>([])
  const [dest, setDest] = useState(tableId || (waiter ? '' : 'takeaway'))
  const [name, setName] = useState('')
  const [note, setNote] = useState('')
  const [method, setMethod] = useState('CASH')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const [drinkId, setDrinkId] = useState('')
  const [q, setQ] = useState('')
  const [given, setGiven] = useState('')
  const [trx, setTrx] = useState('')
  const [auto, setAuto] = useState(() => { try { return localStorage.getItem('pos-auto') === '1' } catch { return false } })
  // Held and last orders stay on this device only.
  const load = (k: string): Line[][] => { try { return JSON.parse(localStorage.getItem(k) ?? '[]') } catch { return [] } }
  const save = (k: string, v: Line[][]) => { try { localStorage.setItem(k, JSON.stringify(v)) } catch {} }
  const [held, setHeld] = useState(() => load('pos-held'))
  const [last] = useState(() => load('pos-last')[0])
  const keepHeld = (v: Line[][]) => { setHeld(v); save('pos-held', v) }
  // Re-check saved lines against today's menu and prices.
  const restore = (saved: Line[]) => saved.flatMap((l) => {
    const i = [...items, ...comboItems].find((x) => x.id === l.itemId)
    if (!i) return []
    const opts = i.modifierGroups.flatMap((g) => g.options).filter((o) => l.optionIds.includes(o.id))
    return [{ ...l, combo: i.combo ? i : undefined, optionIds: opts.map((o) => o.id), unit: i.price + opts.reduce((s, o) => s + o.price, 0) }]
  })
  const comboItems: Item[] = combos.map((c) => ({ id: c.id, name: c.name, price: c.basePrice, imageUrl: c.imageUrl, category: { name: 'Combo meals' }, combo: true, modifierGroups: c.steps }))
  const all = [...items, ...comboItems]
  const cats = [...new Set([...all].sort((a, b) => (a.category.sort ?? -1) - (b.category.sort ?? -1)).map((i) => i.category.name))]
  const drinks = items.filter(isDrink)
  const fries = items.find((i) => isFries(i) && quick(i))
  const mealDrinks = drinks.filter(quick)
  const drink = mealDrinks.find((d) => d.id === drinkId) ?? mealDrinks[0]
  const best = popular.map((id) => items.find((i) => i.id === id)).filter((i): i is Item => !!i).slice(0, 8)
  const total = lines.reduce((s, l) => s + l.unit * l.qty, 0)
  const table = tables.find((t: any) => t.id === dest) as any
  const unpaid = table?.sessions?.[0]?.bill?.status !== 'PAID' ? table?.sessions?.[0]?.bill : undefined
  const due = estimateTotal((unpaid?.subtotal ?? 0) + total, restaurant, dest !== 'takeaway', unpaid?.discount ?? 0)
  const short = method === 'CASH' && given !== '' && Math.round(Number(given) * 100) < due
  const open = (i: Item) => { setItem(i); setPicked([]); setQty(1); setError('') }
  const change = (n: number, q: number) => setLines(q < 1 ? lines.filter((_, x) => x !== n) : lines.map((l, x) => (x === n ? { ...l, qty: Math.min(20, q) } : l)))

  function add(meal = false) {
    if (!item) return
    const missing = item.modifierGroups.find((g) => g.options.filter((o) => picked.includes(o.id)).length < g.minSelect)
    if (missing) return setError(`Please choose ${missing.name}`)
    const opts = item.modifierGroups.flatMap((g) => g.options).filter((o) => picked.includes(o.id))
    setLines([...lines, { combo: item.combo ? item : undefined, itemId: item.id, optionIds: picked, qty, label: [item.name, ...opts.map((o) => o.name)].join(', '), unit: item.price + opts.reduce((s, o) => s + o.price, 0) },
      ...(meal && fries && drink ? [fries, drink].map((x) => ({ itemId: x.id, optionIds: [], qty, label: x.name, unit: x.price })) : [])])
    setItem(undefined)
  }

  async function submit(paid: boolean) {
    setBusy(true); setError('')
    const common = { key: crypto.randomUUID(), note, ...(paid && method !== 'CASH' && trx ? { trxId: trx } : {}), lines: lines.map(({ combo, itemId, optionIds, qty }) => combo
      ? { comboId: itemId, qty, selections: Object.fromEntries(combo.modifierGroups.map((g) => [g.id, g.options.filter((o) => optionIds.includes(o.id)).map((o) => o.id)])) }
      : { itemId, optionIds, qty }) }
    const body = dest === 'takeaway' ? { action: 'takeaway', name, method, paid, ...(paid ? { expected: due } : {}), ...common } : { action: 'tableOrder', tableId: dest, paid, method, ...(paid ? { expected: due } : {}), ...common }
    try {
      const res: any = await api('/api/staff/board', { body })
      save('pos-last', [lines])
      // Two print windows need pop-ups to be allowed for this site.
      if (auto) { const where = table ? `${table.zone} · ${table.number}` : `Takeaway ${name}`; printKot(where, lines, note); if (res?.bill) printReceipt(res.bill, restaurant, paid ? method : undefined) }
      setDone({ where: table ? `${table.zone} · ${table.number}` : `Takeaway ${name}`, bill: res?.bill, change: paid && method === 'CASH' && given !== '' ? Math.round(Number(given) * 100) - due : undefined })
      onDone()
    } catch (e) {
      // fetch throws TypeError only when the server could not be reached.
      if (!(e instanceof TypeError)) { setError((e as Error).message); setBusy(false); return }
      const where = table ? `${table.zone} · ${table.number}` : `Takeaway ${name}`
      try { queueOrder({ body, where, total: due }) } catch { setError('Could not save offline. Write this order down.'); setBusy(false); return }
      if (auto) printKot(where, lines, note)
      setDone({ where, offline: true, change: paid && method === 'CASH' && given !== '' ? Math.round(Number(given) * 100) - due : undefined })
    }
  }

  if (done) return (
    <div role="dialog" aria-modal="true" aria-label="Order sent" className="fixed inset-0 z-40 flex flex-col items-center justify-center gap-3 bg-white p-4">
      <b className="text-xl">{done.offline ? 'Saved offline. Give the KOT to the kitchen.' : 'Sent to kitchen ✓'}</b>
      {done.bill && <b className="text-5xl">Token {done.bill.billNumber}</b>}
      <button className={btn} onClick={() => printKot(done.where, lines, note)}>Print kitchen ticket (KOT)</button>
      {done.bill && <button className={btn} onClick={() => printReceipt(done.bill, restaurant, done.bill.status === 'PAID' ? method : undefined)}>Print receipt</button>}
      {done.change !== undefined && <b className="text-2xl text-green-800">Change to return {formatBDT(done.change)}</b>}
      <button className="rounded-lg bg-brand p-3 font-bold text-brand-foreground" onClick={onClose}>Done</button>
    </div>
  )

  return (
    <div role={embedded ? undefined : 'dialog'} aria-label="New order" className={embedded ? 'p-3' : 'fixed inset-0 z-40 overflow-y-auto bg-white p-3 md:overflow-hidden'}>
      <div className="mx-auto flex max-w-7xl flex-col md:h-full">
        <div className="flex items-center justify-between"><b className="text-xl">New order</b>{!embedded && <button className={btn} onClick={() => { if (!lines.length || confirm('Discard this order?')) onClose() }}>✕ Close</button>}</div>
        <div className="md:grid md:min-h-0 md:flex-1 md:grid-cols-[minmax(0,1fr)_20rem] md:grid-rows-1 md:gap-3 lg:grid-cols-[minmax(0,1fr)_24rem]">
        <div className="md:overflow-y-auto">
        {cat && <button className={`${btn} my-2`} onClick={() => setCat('')}>← All sections</button>}
        <input type="search" aria-label="Search food" placeholder="খাবার খুঁজুন / Search" value={q} onChange={(e) => setQ(e.target.value)} className="mt-2 w-full rounded-lg border p-3" />
        {q.trim() && <div className="mt-2 grid grid-cols-2 gap-2">{all.filter((i) => i.name.toLowerCase().includes(q.trim().toLowerCase())).map((i) => <button key={i.id} className={`${btn} text-left`} onClick={() => open(i)}>{i.name}<br />{formatBDT(i.price)}</button>)}</div>}
        {!cat && best.length > 0 && <div className="mt-2">
          <b>🔥 Popular</b>
          <div className="mt-1 grid grid-cols-2 gap-2 lg:grid-cols-4">
            {best.map((i) => <button key={i.id} className="rounded-xl border-2 border-brand p-2 text-left text-sm" onClick={() => open(i)}><b className="block">{i.name}</b>{formatBDT(i.price)}</button>)}
          </div>
          <b className="mt-3 block">Sections</b>
        </div>}
        <div className="mt-2 grid grid-cols-2 gap-2 lg:grid-cols-4">
          {(cat ? all.filter((i) => i.category.name === cat) : cats.map((c) => all.find((i) => i.category.name === c && i.imageUrl) ?? all.find((i) => i.category.name === c)!)).map((i) => {
            const img = (!cat && i.category.imageUrl) || i.imageUrl
            return (
            <button key={i.id} className="overflow-hidden rounded-xl border text-left" onClick={() => (cat ? open(i) : setCat(i.category.name))}>
              {img ? <img src={img} alt="" loading="lazy" className="aspect-[4/3] w-full object-cover" /> : <span className="flex aspect-[4/3] items-center justify-center text-3xl">🍽️</span>}
              <span className="block p-2 text-sm"><b className="block">{cat ? i.name : i.category.name}</b>{cat ? formatBDT(i.price) : `${all.filter((x) => x.category.name === i.category.name).length} items`}</span>
            </button>
          )})}
        </div>
        </div>

        <section className="mt-3 flex flex-col gap-2 rounded-xl border p-3 md:mt-2 md:overflow-y-auto">
          <b>Order ({lines.length})</b>
          <div className="flex flex-wrap gap-2">
            {lines.length > 0 && <button className={btn} onClick={() => { keepHeld([...held, lines]); setLines([]) }}>⏸ Hold</button>}
            {!lines.length && held.map((h, n) => <button key={n} className={btn} onClick={() => { setLines(restore(h)); keepHeld(held.filter((_, x) => x !== n)) }}>▶ Held {n + 1} ({h.length})</button>)}
            {!lines.length && last && <button className={btn} onClick={() => setLines(restore(last))}>↻ আগের অর্ডার</button>}
          </div>
          {lines.map((l, n) => (
            <div key={n} className="flex items-center gap-2 text-sm"><span className="flex-1">{l.label} · {formatBDT(l.unit * l.qty)}</span>
              <button aria-label="Less" className={btn} onClick={() => change(n, l.qty - 1)}>−</button>{l.qty}<button aria-label="More" className={btn} onClick={() => change(n, l.qty + 1)}>+</button>
            </div>
          ))}
          {lines.length > 0 && drinks.length > 0 && <div className="flex flex-wrap items-center gap-2 text-sm"><span>Any drinks?</span>{drinks.map((d) => <button key={d.id} className={btn} onClick={() => open(d)}>+ {d.name}</button>)}</div>}
          <select aria-label="Order for" value={dest} onChange={(e) => setDest(e.target.value)}>{waiter ? <option value="" disabled>Choose table</option> : <option value="takeaway">Takeaway</option>}{tables.map((t) => <option key={t.id} value={t.id}>{t.zone} · {t.number}</option>)}</select>
          {dest === 'takeaway' && <input value={name} maxLength={80} onChange={(e) => setName(e.target.value)} placeholder="Customer name (optional)" />}
          {!waiter && <select aria-label="Payment method" value={method} onChange={(e) => setMethod(e.target.value)}>{[['CASH', 'Cash'], ['BKASH', 'bKash'], ['NAGAD', 'Nagad'], ['ROCKET', 'Rocket']].map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select>}
          <input value={note} maxLength={300} onChange={(e) => setNote(e.target.value)} placeholder="Note for kitchen, e.g. no onion" />
          <p className="font-bold">Food total {formatBDT(total)}</p>
          {!item && <p role="alert" className="text-sm text-red-700">{error}</p>}
          {method !== 'CASH' && <input value={trx} maxLength={40} onChange={(e) => setTrx(e.target.value)} placeholder="TrxID (optional)" aria-label="Transaction ID" />}
          <label className="text-sm"><input type="checkbox" checked={auto} onChange={(e) => { setAuto(e.target.checked); try { localStorage.setItem('pos-auto', e.target.checked ? '1' : '0') } catch {} }} /> Auto print KOT and receipt</label>
          {!waiter && lines.length > 0 && method === 'CASH' && <CashBox total={due} given={given} onGiven={setGiven} />}
          {!waiter && <button disabled={busy || !lines.length || short} className="shrink-0 rounded-lg bg-brand p-3 font-bold text-brand-foreground disabled:opacity-50" onClick={() => void submit(true)}>Payment received · Place order</button>}
          <button disabled={busy || !lines.length || !dest} className={`${btn} shrink-0 disabled:opacity-50`} onClick={() => void submit(false)}>{waiter ? 'Send to kitchen' : 'Pay later · Place order'}</button>
        </section>
        </div>
      </div>

      {item && (
        <div className="fixed inset-0 flex items-end justify-center bg-black/50 p-3 sm:items-center">
          <div className="flex max-h-full w-full max-w-md flex-col gap-2 overflow-y-auto rounded-2xl bg-white p-4">
            <b className="text-lg">{item.name}</b>
            {item.modifierGroups.map((g) => (
              <div key={g.id} className="flex flex-wrap gap-2"><span className="w-full text-sm">{g.name}{g.minSelect > 0 && ' (required)'}</span>
                {g.options.map((o: any) => {
                  const on = picked.includes(o.id)
                  const price = o.price > 0 && `+${formatBDT(o.price)}`
                  return <button key={o.id} aria-pressed={on} className={item.combo ? 'flex w-24 flex-col items-center gap-1 text-center text-xs font-bold' : `${btn} ${on ? 'border-brand bg-red-50' : ''}`} onClick={() => {
                  if (picked.includes(o.id)) return setPicked(picked.filter((x) => x !== o.id))
                  const inGroup = picked.filter((x) => g.options.some((y) => y.id === x))
                  setPicked([...picked.filter((x) => inGroup.length < g.maxSelect || x !== inGroup[0]), o.id])
                }}>
                    {item.combo && <span className={`flex size-20 items-center justify-center overflow-hidden rounded-full border-4 bg-orange-50 text-2xl ${on ? 'border-brand' : 'border-transparent'}`}>{o.layerImageUrl ? <img src={o.layerImageUrl} alt="" className="size-full object-cover" /> : '🍽️'}</span>}
                    <span>{on && item.combo && '✓ '}{o.name} {price}</span>
                  </button>
                })}
              </div>
            ))}
            <div className="flex items-center gap-3"><button className={btn} onClick={() => setQty(Math.max(1, qty - 1))}>−</button><b>{qty}</b><button className={btn} onClick={() => setQty(Math.min(20, qty + 1))}>+</button></div>
            <p role="alert" className="text-sm text-red-700">{error}</p>
            <div className="flex gap-2"><button className={`${btn} flex-1`} onClick={() => { setItem(undefined); setError('') }}>Cancel</button><button className="flex-1 rounded-lg bg-brand p-3 font-bold text-brand-foreground" onClick={() => add()}>Add to order</button></div>
            {isMain(item) && fries && drink && <div className="rounded-xl border-2 border-brand p-2">
              <b>মিল বানাবেন?</b>
              {mealDrinks.length > 1 && <select aria-label="Meal drink" className="my-2 w-full rounded border p-2" value={drink.id} onChange={(e) => setDrinkId(e.target.value)}>{mealDrinks.map((d) => <option key={d.id} value={d.id}>{d.name} {formatBDT(d.price)}</option>)}</select>}
              <button className="w-full rounded-lg bg-brand p-3 font-bold text-brand-foreground" onClick={() => add(true)}>🍟🥤 {fries.name} + {drink.name} (+{formatBDT((fries.price + drink.price) * qty)})</button>
            </div>}
          </div>
        </div>
      )}
    </div>
  )
}
