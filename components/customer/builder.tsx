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

// [left %, top %, width %] on the tray, filled back row first
const slots = [[8, 14, 36], [38, 11, 36], [62, 22, 30], [10, 42, 34], [37, 40, 34], [63, 50, 24], [24, 62, 22], [45, 63, 22], [68, 32, 22]]

export function Builder({ table, onClose }: { table: { tableId: string; token: string }; onClose: () => void }) {
  const { pick, money } = useLang()
  const { data } = useSWR<Combo[]>('/api/combos', fetcher)
  const [comboIndex, setCombo] = useState(0)
  const [stepIndex, setStep] = useState(0)
  const [history, setHistory] = useState<string[][]>([[]])
  const [view, setView] = useState<'build' | 'review' | 'sent'>('build')
  const [qty, setQty] = useState(1)
  const [key, setKey] = useState(newIdempotencyKey)
  const [sent, setSent] = useState<{ billId: string; orderId: string }>()
  const [msg, setMsg] = useState('')
  const [busy, setBusy] = useState(false)
  const { data: bill } = useSWR<{ bill: { orders: { id: string; orderNumber: number; status: string }[] } }>(sent ? `/api/bills/${sent.billId}` : null, fetcher, { refreshInterval: 4000 })
  const combo = data?.[comboIndex]
  const red = 'bg-[#d9231c] text-white'
  const shell = 'fixed inset-0 z-50 mx-auto flex max-w-lg flex-col overflow-y-auto bg-[#fdf8f3] p-4 text-[#1d1410]'
  if (!combo) return <div className={shell}><button onClick={onClose}>← {pick('Menu', 'মেনু')}</button><p>{data ? pick('No platter available', 'কোনো প্ল্যাটার নেই') : '…'}</p></div>

  const chosen = history[history.length - 1]
  const step = combo.steps[stepIndex] ?? combo.steps[0]
  const picks = combo.steps.flatMap((s) => s.options.filter((o) => chosen.includes(o.id)))
  const total = combo.basePrice + picks.reduce((s, o) => s + o.price, 0)
  const missing = combo.steps.find((s) => s.options.filter((o) => chosen.includes(o.id)).length < s.minSelect)
  const set = (ids: string[]) => { setHistory([...history, ids]); setKey(newIdempotencyKey()) }
  function toggle(o: Opt) {
    if (chosen.includes(o.id)) return set(chosen.filter((x) => x !== o.id))
    const inStep = chosen.filter((x) => step.options.some((p) => p.id === x))
    const drop = inStep.length >= step.maxSelect ? inStep[0] : null
    set([...chosen.filter((x) => x !== drop), o.id])
  }
  async function place() {
    setBusy(true); setMsg('')
    try {
      const selections = Object.fromEntries(combo!.steps.map((s) => [s.id, s.options.filter((o) => chosen.includes(o.id)).map((o) => o.id)]))
      setSent(await api('/api/orders', { body: { mode: 'DINE_IN', idempotencyKey: key, dineIn: table, lines: [{ kind: 'combo', comboId: combo!.id, qty, selections }] } }))
      setView('sent')
    } catch (e) { setMsg((e as Error).message) }
    setBusy(false)
  }

  const summary = picks.map((o) => pick(o.name, o.nameBn)).join(' · ')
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
        <div className="mt-3 rounded-xl border bg-white p-3 text-sm"><b>{qty}× {pick(combo.name, combo.nameBn)}</b> — {money(total * qty)}<p className="opacity-60">{summary}</p></div>
        <p role="alert">{msg}</p>
      </div>
    )
  }
  if (view === 'review') {
    return (
      <div className={shell}>
        <button className="self-start" onClick={() => setView('build')}>‹ {pick('Back', 'ফিরে যান')}</button>
        <h2 className="my-2 text-2xl font-extrabold">{pick('Your', 'আপনার')} <span className="text-[#c2410c]">{pick('order', 'অর্ডার')}</span></h2>
        <div className="rounded-xl border bg-white p-3"><b>{pick(combo.name, combo.nameBn)}</b><p className="text-sm opacity-60">{summary}</p>
          <div className="mt-2 flex items-center justify-between"><b>{money(total * qty)}</b><span className="rounded-full border px-2"><button className="px-3" onClick={() => { setQty(Math.max(1, qty - 1)); setKey(newIdempotencyKey()) }}>−</button>{qty}<button className="px-3" onClick={() => { setQty(Math.min(10, qty + 1)); setKey(newIdempotencyKey()) }}>+</button></span></div></div>
        <p role="alert" className="my-2 text-red-700">{msg}</p>
        <button disabled={busy} className={`${red} mt-auto flex justify-between rounded-full p-4 font-bold`} onClick={place}><span>{pick('Place order', 'অর্ডার দিন')}</span><span>{money(total * qty)}</span></button>
      </div>
    )
  }
  return (
    <div className={shell}>
      <style>{'@keyframes drop{0%{opacity:0;transform:translateY(-70px) scale(1.25)}55%{opacity:1;transform:translateY(0) scale(1.15,.82)}75%{transform:translateY(-8px) scale(.95,1.06)}100%{transform:none}}@media (prefers-reduced-motion:reduce){*{animation:none!important}}'}</style>
      <div className="flex items-center gap-3"><button className="text-2xl" onClick={onClose} aria-label="Back">‹</button><b className="flex-1 text-lg text-[#d9231c]">{pick('Shorshe', 'সর্ষে')}</b>
        <button disabled={history.length < 2} className="disabled:opacity-30" onClick={() => setHistory(history.slice(0, -1))}>↶ {pick('Undo', 'আগেরটা')}</button>
        <button onClick={() => set([])} aria-label="Reset">⟳</button></div>
      <h2 className="mt-2 text-2xl font-extrabold">{pick('Build your', 'নিজেই বানান')} <span className="text-[#c2410c]">{pick(combo.name, combo.nameBn)}</span></h2>
      <div className="flex items-center justify-between"><span className="rounded-full bg-[#d9231c] px-3 py-1 text-xs text-white">Dine in</span>
        {data!.length > 1 && <select value={comboIndex} onChange={(e) => { setCombo(Number(e.target.value)); setStep(0); setHistory([[]]); setKey(newIdempotencyKey()) }}>{data!.map((c, n) => <option key={c.id} value={n}>{pick(c.name, c.nameBn)}</option>)}</select>}</div>
      <div className="relative my-3 aspect-[4/3] w-full shrink-0">
        <div className="absolute inset-x-0 bottom-[4%] top-[14%] rounded-[2rem] p-3 shadow-[0_24px_30px_-12px_rgba(60,40,20,.45),inset_0_2px_2px_#fff,inset_0_-5px_8px_#7d828a]" style={{ background: 'linear-gradient(145deg,#f4f5f6,#a9adb4 45%,#e3e5e8 70%,#93979e)', transform: 'perspective(700px) rotateX(24deg)' }}>
          <div className="size-full rounded-[1.4rem] shadow-[inset_0_4px_12px_rgba(80,60,30,.45)]" style={{ background: 'repeating-linear-gradient(115deg,transparent 0 22px,rgba(255,255,255,.22) 23px,transparent 26px),radial-gradient(circle at 40% 35%,#f1dcb6,#d6b684)' }} />
        </div>
        {picks.map((o, n) => { const [x, y, w] = slots[n % slots.length]; return (
          <span key={o.id} className="absolute aspect-square drop-shadow-[0_8px_6px_rgba(70,35,5,.4)]" style={{ left: `${x}%`, top: `${y}%`, width: `${w}%`, zIndex: Math.round(y + w), animation: 'drop .5s cubic-bezier(.3,.7,.4,1) both' }}><Food o={o} className="size-full text-6xl" /></span>) })}
      </div>
      <div className="flex shrink-0 gap-2 overflow-x-auto pb-2">
        {combo.steps.map((s, n) => { const count = s.options.filter((o) => chosen.includes(o.id)).length; return (
          <button key={s.id} className={`whitespace-nowrap rounded-full border px-4 py-2 text-sm ${s.id === step.id ? red : 'bg-white'}`} onClick={() => setStep(n)}>{pick(s.name, s.nameBn)}{count > 0 && <span className="ml-1 rounded-full bg-white px-1.5 text-xs font-bold text-[#d9231c]">{count}</span>}</button>) })}
      </div>
      <div className="grid grid-cols-4 gap-2">
        {step.options.map((o) => { const on = chosen.includes(o.id); return (
          <button key={o.id} aria-pressed={on} className="flex flex-col items-center text-center text-xs" onClick={() => toggle(o)}>
            <span className={`relative flex size-16 items-center justify-center rounded-full border-2 ${on ? 'border-[#d9231c] bg-red-50' : 'border-transparent bg-white'}`}><Food o={o} className="size-12 text-4xl" />{on && <span className={`${red} absolute -right-1 -top-1 size-5 rounded-full leading-5`}>✓</span>}</span>
            {pick(o.name, o.nameBn)}<span className="opacity-50">{o.price ? `+${money(o.price)}` : ''}</span>
          </button>) })}
      </div>
      <button className={`${red} sticky bottom-0 mt-auto flex shrink-0 justify-between rounded-full p-4 font-bold`} onClick={() => { if (missing) { setStep(combo.steps.indexOf(missing)); setMsg(pick(`Choose ${missing.name}`, `${missing.nameBn} বেছে নিন`)) } else { setMsg(''); setView('review') } }}>
        <span>{msg && missing ? msg : pick('Add to order', 'অর্ডারে যোগ করুন')}</span><span>{money(total)}</span></button>
    </div>
  )
}
