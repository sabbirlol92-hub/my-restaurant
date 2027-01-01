'use client'
import { useState } from 'react'
import useSWR from 'swr'
import { api, fetcher, newIdempotencyKey } from '@/lib/api-client'
import { useLang } from '@/components/customer/lang-provider'

type Opt = { id: string; name: string; nameBn: string; price: number; layerImageUrl: string | null; layerColor: string }
type Step = { id: string; name: string; nameBn: string; minSelect: number; maxSelect: number; options: Opt[] }
type Combo = { id: string; name: string; nameBn: string; basePrice: number; steps: Step[] }

const icons: [RegExp, string][] = [[/chicken|roast|wing|tikka/i, '🍗'], [/beef|mutton|kebab|bhuna/i, '🍖'], [/fish|ilish|prawn/i, '🐟'], [/rice|biryani|polao|tehari|kacchi/i, '🍛'], [/naan|paratha|roti|bread/i, '🫓'], [/fries|potato/i, '🍟'], [/egg/i, '🥚'], [/salad|veg/i, '🥗'], [/chili|hot|spicy|naga/i, '🌶️'], [/dip|sauce|raita|chutney/i, '🥣'], [/drink|borhani|lassi|cola|water|juice/i, '🥤'], [/firni|sweet|dessert/i, '🍮']]

function Food({ o, className }: { o: Opt; className: string }) {
  if (o.layerImageUrl) return <img src={o.layerImageUrl} alt="" className={`${className} object-contain drop-shadow-lg`} />
  const icon = icons.find(([r]) => r.test(o.name))?.[1]
  return <span className={`${className} flex items-center justify-center rounded-full leading-none drop-shadow`} style={icon ? undefined : { background: o.layerColor }}>{icon}</span>
}

// Tray zones as [left %, top %, width %]; the step's name decides which zone its options land in
const zones: [RegExp, number[][]][] = [
  [/drink|পানীয়|ড্রিংক/i, [[70, 3, 16], [81, 4, 16], [59, 2, 16]]],
  [/dip|sauce|ডিপ|সস/i, [[37, 61, 11], [48, 61, 11], [59, 60, 11], [70, 58, 11]]],
  [/side|সাইড/i, [[64, 48, 17], [53, 52, 16], [18, 55, 16]]],
  [/fries|loaded|ফ্রাই/i, [[15, 43, 27], [37, 45, 27], [56, 40, 25]]],
  [/./, [[15, 23, 27], [36, 21, 27], [57, 22, 26], [20, 33, 27], [43, 33, 27], [61, 32, 22]]],
]

export function Builder({ table, onClose }: { table: { tableId: string; token: string }; onClose: () => void }) {
  const { pick, money } = useLang()
  const { data } = useSWR<Combo[]>('/api/combos', fetcher)
  const [comboIndex, setCombo] = useState(0)
  const [stepIndex, setStep] = useState(0)
  const [history, setHistory] = useState<string[][]>([[]])
  const [view, setView] = useState<'build' | 'review' | 'sent'>('build')
  const [cart, setCart] = useState<{ comboId: string; name: string; nameBn: string; selections: Record<string, string[]>; summary: string; price: number; qty: number }[]>([])
  const [key, setKey] = useState(newIdempotencyKey)
  const [sent, setSent] = useState<{ billId: string; orderId: string }>()
  const [msg, setMsg] = useState('')
  const [busy, setBusy] = useState(false)
  const { data: bill } = useSWR<{ bill: { orders: { id: string; orderNumber: number; status: string }[] } }>(sent ? `/api/bills/${sent.billId}` : null, fetcher, { refreshInterval: 4000 })
  const combo = data?.[comboIndex]
  const { data: menu } = useSWR<{ id: string; name: string; items: { id: string; name: string; price: number; imageUrl: string | null; modifierGroups: { minSelect: number }[] }[] }[]>('/api/menu', fetcher)
  const { data: payments } = useSWR<{ cash?: boolean; wallets: { method: string; number: string; label: string }[] }>('/api/settings', fetcher)
  const [extras, setExtras] = useState<Record<string, number>>({})
  const [method, setMethod] = useState('')
  const [paid, setPaid] = useState('')
  // Items with a required choice are ordered from the main menu, where the choice can be made.
  const items = (menu ?? []).flatMap((c) => c.items).filter((i) => i.modifierGroups.every((g) => !g.minSelect))
  const extraLines = items.filter((i) => extras[i.id])
  const addExtra = (id: string, d: number) => { setExtras({ ...extras, [id]: Math.max(0, Math.min(20, (extras[id] ?? 0) + d)) }); setKey(newIdempotencyKey()) }
  const red = 'bg-[#d9231c] text-white'
  const shell = 'fixed inset-0 z-50 mx-auto flex max-w-lg flex-col overflow-y-auto bg-[#fdf8f3] p-4 text-[#1d1410]'
  if (!combo) return <div className={shell}><button onClick={onClose}>← {pick('Menu', 'মেনু')}</button><p>{data ? pick('No platter available', 'কোনো প্ল্যাটার নেই') : '…'}</p></div>

  const chosen = history[history.length - 1]
  const step = combo.steps[stepIndex] ?? combo.steps[0]
  const count = (id: string) => chosen.filter((x) => x === id).length
  const inStepIds = (s: Step) => chosen.filter((x) => s.options.some((o) => o.id === x))
  const picks = combo.steps.flatMap((s) => s.options.flatMap((o) => Array.from({ length: count(o.id) }, (_, k) => ({ ...o, key: `${o.id}-${k}` }))))
  const total = combo.basePrice + picks.reduce((s, o) => s + o.price, 0)
  const missing = combo.steps.find((s) => inStepIds(s).length < s.minSelect)
  const set = (ids: string[]) => { setHistory([...history, ids]); setKey(newIdempotencyKey()) }
  function add(o: Opt) {
    // Single-choice steps swap the choice; other steps add one more each tap.
    if (step.maxSelect === 1) return set(count(o.id) ? chosen.filter((x) => x !== o.id) : [...chosen.filter((x) => !step.options.some((p) => p.id === x)), o.id])
    if (inStepIds(step).length < step.maxSelect) set([...chosen, o.id])
  }
  const removeOne = (id: string) => { const i = chosen.lastIndexOf(id); set(chosen.filter((_, n) => n !== i)) }
  const cartTotal = cart.reduce((sum, l) => sum + l.price * l.qty, 0) + extraLines.reduce((sum, i) => sum + i.price * extras[i.id], 0)
  function changeQty(i: number, d: number) {
    setCart(cart.map((l, n) => (n === i ? { ...l, qty: Math.min(10, l.qty + d) } : l)).filter((l) => l.qty > 0)); setKey(newIdempotencyKey())
  }
  async function place() {
    setBusy(true); setMsg('')
    try {
      const lines = [...cart.map(({ comboId, qty, selections }) => ({ kind: 'combo', comboId, qty, selections })), ...extraLines.map((i) => ({ kind: 'item', menuItemId: i.id, qty: extras[i.id], optionIds: [] }))]
      setSent(await api('/api/orders', { body: { mode: 'DINE_IN', idempotencyKey: key, dineIn: table, lines, note: `Payment: ${method}` } }))
      setView('sent')
      // Tells staff a waiter should collect the bill; the order is already placed if this fails.
      if (method === 'Cash to waiter') void api('/api/table/alert', { body: { ...table, kind: 'bill' } }).catch(() => {})
    } catch (e) { setMsg((e as Error).message) }
    setBusy(false)
  }

  const summary = [...new Set(chosen)].flatMap((id) => { const o = picks.find((p) => p.id === id); return o ? [`${count(id) > 1 ? `${count(id)}× ` : ''}${pick(o.name, o.nameBn)}`] : [] }).join(' · ')
  function addToCart() {
    const selections = Object.fromEntries(combo!.steps.map((s) => [s.id, inStepIds(s)]))
    setCart([...cart, { comboId: combo!.id, name: combo!.name, nameBn: combo!.nameBn, selections, summary, price: total, qty: 1 }])
    setHistory([[]]); setStep(0); setKey(newIdempotencyKey()); setMsg(''); setView('review')
  }
  const order = bill?.bill.orders.find((o) => o.id === sent?.orderId)
  if (view === 'sent') {
    const at = ({ PREPARING: 1, READY: 2, SERVED: 2 } as Record<string, number>)[order?.status ?? ''] ?? 0
    const cancelled = order?.status === 'CANCELLED' || order?.status === 'REJECTED'
    return (
      <div className={shell}>
        <button className="self-end text-xl" onClick={onClose} aria-label="Close">✕</button>
        <p className="text-4xl font-extrabold text-[#c2410c]">No. {order?.orderNumber ?? '…'}</p>
        <h2 className="text-2xl font-bold">{cancelled ? pick('Order cancelled', 'অর্ডার বাতিল') : pick('Order sent', 'অর্ডার পাঠানো হয়েছে')}</h2>
        {!cancelled && <div className="my-4 grid grid-cols-3 gap-1 text-sm">{[['Sent', 'পাঠানো'], ['Preparing', 'রান্না হচ্ছে'], ['Ready', 'তৈরি']].map(([en, bn], n) => <span key={en} className={`border-t-4 pt-1 ${n <= at ? 'border-[#d9231c] font-bold' : 'border-black/10 opacity-50'}`}>{pick(en, bn)}</span>)}</div>}
        {(order?.status === 'PLACED' || order?.status === 'ACCEPTED') && (
          <div className="flex items-center justify-between gap-2 rounded-xl bg-red-50 p-3 text-sm"><span>{pick('Free to cancel until the kitchen starts', 'রান্না শুরুর আগে বাতিল করা যাবে')}</span>
            <button className="rounded-lg border border-red-300 px-3 py-1 font-bold text-red-700" onClick={() => api('/api/table/cancel', { body: { ...table, orderId: order.id } }).catch((e) => setMsg(e.message))}>{pick('Cancel order', 'বাতিল')}</button></div>
        )}
        {cart.map((l, i) => <div key={i} className="mt-3 rounded-xl border bg-white p-3 text-sm"><b>{l.qty}× {pick(l.name, l.nameBn)}</b> — {money(l.price * l.qty)}<p className="opacity-60">{l.summary}</p></div>)}
        {extraLines.map((i) => <p key={i.id} className="mt-2 text-sm">{extras[i.id]}× {i.name}: {money(i.price * extras[i.id])}</p>)}
        {method.startsWith('Cash') ? <p className="mt-4 rounded-xl bg-white p-3 font-bold">{method === 'Cash to waiter' ? 'Please pay cash to your waiter.' : 'Please pay cash at the counter.'}</p> : paid ? <p className="mt-4 font-bold text-green-700">{paid}</p> : (
          <form className="mt-4 flex flex-col gap-2 rounded-xl border bg-white p-3 text-sm" onSubmit={async (e) => {
            e.preventDefault()
            try {
              await api(`/api/bills/${sent!.billId}/pay`, { body: { method, ...Object.fromEntries(new FormData(e.currentTarget)) } })
              setPaid('Payment submitted. Staff will verify it.'); setMsg('')
            } catch (x) { setMsg((x as Error).message) }
          }}>
            <p>Send {bill?.bill && 'total' in bill.bill ? <b>{money(Number(bill.bill.total))}</b> : 'the bill total'} by {method} to <b>{payments?.wallets.find((w) => w.method === method)?.number}</b></p>
            <input name="senderNumber" required inputMode="numeric" placeholder="Your wallet number" className="rounded border p-3" />
            <input name="trxId" required placeholder="Transaction ID" className="rounded border p-3" />
            <button className={`${red} rounded-full p-3 font-bold`}>Submit payment</button>
          </form>
        )}
        <p role="alert" className="text-red-700">{msg}</p>
      </div>
    )
  }
  if (view === 'review') {
    return (
      <div className={shell}>
        <button className="self-start" onClick={() => setView('build')}>‹ {pick('Back', 'ফিরে যান')}</button>
        <h2 className="my-2 text-2xl font-extrabold">{pick('Your', 'আপনার')} <span className="text-[#c2410c]">{pick('order', 'অর্ডার')}</span></h2>
        {cart.length === 0 && <p>{pick('Your cart is empty', 'কার্ট খালি')}</p>}
        {cart.map((l, i) => (
          <div key={i} className="mb-2 rounded-xl border bg-white p-3"><b>{pick(l.name, l.nameBn)}</b><p className="text-sm opacity-60">{l.summary}</p>
            <div className="mt-2 flex items-center justify-between"><b>{money(l.price * l.qty)}</b><span className="rounded-full border px-2"><button className="px-3" aria-label="Less" onClick={() => changeQty(i, -1)}>{l.qty === 1 ? '🗑' : '−'}</button>{l.qty}<button className="px-3" aria-label="More" onClick={() => changeQty(i, 1)}>+</button></span></div></div>
        ))}
        <button className="rounded-full border border-[#d9231c] p-3 font-bold text-[#d9231c]" onClick={() => setView('build')}>+ {pick('Make another', 'আরেকটা বানান')}</button>
        <h3 className="mt-5 font-bold">Add something else</h3>
        {items.map((i) => (
          <div key={i.id} className="flex items-center gap-3 border-b py-2">
            {i.imageUrl && <img src={i.imageUrl} alt="" className="size-12 rounded object-cover" />}
            <span className="flex-1 text-sm">{i.name}<br />{money(i.price)}</span>
            {extras[i.id] > 0 && <><button className="size-8 rounded-full border" aria-label={`Remove one ${i.name}`} onClick={() => addExtra(i.id, -1)}>−</button>{extras[i.id]}</>}
            <button className="size-8 rounded-full border border-[#d9231c] text-[#d9231c]" aria-label={`Add ${i.name}`} onClick={() => addExtra(i.id, 1)}>+</button>
          </div>
        ))}
        <h3 className="mt-5 font-bold">Choose payment</h3>
        <div className="my-2 flex flex-wrap gap-2">
          {[...(payments?.cash ? ['Cash at counter', 'Cash to waiter'] : []), ...(payments?.wallets.map((w) => w.method) ?? [])].map((m) => <button key={m} aria-pressed={method === m} className={`rounded-full border px-4 py-2 text-sm font-bold ${method === m ? red : 'bg-white'}`} onClick={() => { setMethod(m); setKey(newIdempotencyKey()) }}>{m}</button>)}
        </div>
        <p className="text-xs opacity-60">VAT and service charge, if any, are added to the bill.</p>
        <p role="alert" className="my-2 text-red-700">{msg}</p>
        <button disabled={busy || !method || (!cart.length && !extraLines.length)} className={`${red} sticky bottom-0 mt-auto flex shrink-0 justify-between rounded-full p-4 font-bold disabled:opacity-40`} onClick={place}><span>{pick('Place order', 'অর্ডার দিন')}</span><span>{money(cartTotal)}</span></button>
      </div>
    )
  }
  return (
    <div className={shell}>
      <style>{'@keyframes drop{0%{opacity:0;transform:translateY(-70px) scale(1.25)}55%{opacity:1;transform:translateY(0) scale(1.15,.82)}75%{transform:translateY(-8px) scale(.95,1.06)}100%{transform:none}}@media (prefers-reduced-motion:reduce){*{animation:none!important}}'}</style>
      <div className="flex items-center gap-3"><button className="text-2xl" onClick={onClose} aria-label="Back">‹</button><b className="flex-1 text-lg text-[#d9231c]">{pick('Shorshe', 'সর্ষে')}</b>
        <button disabled={history.length < 2} className="disabled:opacity-30" onClick={() => setHistory(history.slice(0, -1))}>↶ {pick('Undo', 'আগেরটা')}</button>
        <button onClick={() => set([])} aria-label="Reset">⟳</button>
        <button onClick={() => setView('review')} aria-label="Cart">🛒{cart.length > 0 && <sup className="font-bold text-[#d9231c]">{cart.reduce((n, l) => n + l.qty, 0)}</sup>}</button></div>
      <h2 className="mt-2 text-2xl font-extrabold">{pick('Build your', 'নিজেই বানান')} <span className="text-[#c2410c]">{pick(combo.name, combo.nameBn)}</span></h2>
      <div className="flex items-center justify-between"><span className="rounded-full bg-[#d9231c] px-3 py-1 text-xs text-white">Dine in</span>
        {data!.length > 1 && <select value={comboIndex} onChange={(e) => { setCombo(Number(e.target.value)); setStep(0); setHistory([[]]); setKey(newIdempotencyKey()) }}>{data!.map((c, n) => <option key={c.id} value={n}>{pick(c.name, c.nameBn)}</option>)}</select>}</div>
      <div className="relative my-3 aspect-[4/3] w-full shrink-0">
        <img src="/menu/tray.png" alt="" className="absolute inset-0 size-full object-contain mix-blend-multiply" />
        {picks.map((o, n) => {
          const zoneOf = (id: string) => zones.findIndex(([r]) => r.test(combo.steps.find((s) => s.options.some((p) => p.id === id))?.name ?? ''))
          const z = zoneOf(o.id); const slots = zones[z][1]; const i = picks.slice(0, n).filter((p) => zoneOf(p.id) === z).length
          const extra = Math.floor(i / slots.length); const [x, y, w] = slots[i % slots.length]; return (
          <span key={o.key} className="absolute aspect-square drop-shadow-[0_8px_6px_rgba(70,35,5,.4)]" style={{ left: `${x + extra * 3}%`, top: `${y - extra * 4}%`, width: `${w}%`, zIndex: Math.round(y + w), animation: 'drop .5s cubic-bezier(.3,.7,.4,1) both' }}><Food o={o} className="size-full text-6xl" /></span>) })}
      </div>
      <div className="flex shrink-0 gap-2 overflow-x-auto pb-2">
        {combo.steps.map((s, n) => { const total = inStepIds(s).length; return (
          <button key={s.id} className={`whitespace-nowrap rounded-full border px-4 py-2 text-sm ${s.id === step.id ? red : 'bg-white'}`} onClick={() => setStep(n)}>{pick(s.name, s.nameBn)}{total > 0 && <span className="ml-1 rounded-full bg-white px-1.5 text-xs font-bold text-[#d9231c]">{total}</span>}</button>) })}
      </div>
      <div className="grid grid-cols-4 gap-2">
        {step.options.map((o) => { const on = chosen.includes(o.id); return (
          <div key={o.id} className="flex flex-col items-center gap-1">
            <button aria-pressed={on} className="flex flex-col items-center text-center text-xs" onClick={() => add(o)}>
              <span className={`relative flex size-16 items-center justify-center rounded-full border-2 ${on ? 'border-[#d9231c] bg-red-50' : 'border-transparent bg-white'}`}><Food o={o} className="size-12 text-4xl" />{on && <span className={`${red} absolute -right-1 -top-1 rounded-full px-1.5 leading-5`}>{count(o.id)}×</span>}</span>
              {pick(o.name, o.nameBn)}<span className="opacity-50">{o.price ? `+${money(o.price)}` : ''}</span>
            </button>
            {on && <button className="rounded-full border border-[#d9231c] px-3 text-[#d9231c]" aria-label={`Remove one ${o.name}`} onClick={() => removeOne(o.id)}>−</button>}
          </div>) })}
      </div>
      <button className={`${red} sticky bottom-0 mt-auto flex shrink-0 justify-between rounded-full p-4 font-bold`} onClick={() => { if (missing) { setStep(combo.steps.indexOf(missing)); setMsg(pick(`Choose ${missing.name}`, `${missing.nameBn} বেছে নিন`)) } else addToCart() }}>
        <span>{msg && missing ? msg : pick('Add to order', 'অর্ডারে যোগ করুন')}</span><span>{total > combo.basePrice && <small key={total} className="mr-2 opacity-80">+{money(total - combo.basePrice)}</small>}{money(total)}</span></button>
    </div>
  )
}
