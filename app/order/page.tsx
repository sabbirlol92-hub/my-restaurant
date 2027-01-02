'use client'
import { useEffect, useRef, useState } from 'react'
import useSWR from 'swr'
import { api, fetcher, newIdempotencyKey } from '@/lib/api-client'
import { Showcase } from '@/components/customer/showcase'
import { Rate } from '@/components/customer/rate'
import { Builder } from '@/components/customer/builder'
import { LangProvider, useLang } from '@/components/customer/lang-provider'
import { isDrinkName, isFries, isMainName } from '@/lib/meal'
import { useChime } from '@/lib/realtime-client'
import type { CustomerBill } from '@/lib/bill-public'

type Option = { id: string; name: string; nameBn: string; price: number }
type Item = { id: string; name: string; nameBn: string; description: string; price: number; imageUrl: string | null
  modifierGroups: { id: string; name: string; nameBn: string; minSelect: number; maxSelect: number; options: Option[] }[] }
type Cat = { id: string; name: string; nameBn: string; items: Item[] }
type Line = { item: Item; optionIds: string[]; price: number }
type Session = { state: string; tableNumber: number; billId: string; pin: string | null }

export default function Page() {
  return <LangProvider initial="bn"><Order /></LangProvider>
}

function Order() {
  const { pick, money } = useLang()
  const { data } = useSWR<Cat[]>('/api/menu', fetcher)
  const [table, setTable] = useState<{ tableId: string; token: string }>()
  const [session, setSession] = useState<Session>()
  const [cart, setCart] = useState<Line[]>([])
  const [picked, setPicked] = useState<Record<string, string[]>>({})
  const [msg, setMsg] = useState('')
  const [key, setKey] = useState('')
  const [busy, setBusy] = useState(false)
  const [building, setBuilding] = useState(false)
  const [search, setSearch] = useState('')
  const [category, setCategory] = useState('')
  const [offer, setOffer] = useState(false)
  const { data: popular } = useSWR<string[]>('/api/popular', fetcher)
  useEffect(() => {
    const q = new URLSearchParams(location.search)
    const t = { tableId: q.get('table') ?? '', token: q.get('token') ?? '' }
    setTable(t); setKey(newIdempotencyKey())
    api<Session>('/api/table/session', { body: t }).then(setSession).catch((e) => setMsg(e.message))
  }, [])

  useEffect(() => {
    if (session?.state !== 'occupied' || !table) return
    const id = setInterval(() => api<Session>('/api/table/session', { body: table }).then(setSession).catch(() => {}), 5000)
    return () => clearInterval(id)
  }, [session?.state, table])
  const { data: view } = useSWR<{ bill: CustomerBill }>(session?.billId ? `/api/bills/${session.billId}` : null, fetcher, { refreshInterval: 5000 })

  const change = (c: Line[]) => { setCart(c); setKey(newIdempotencyKey()) }
  const [billOpen, setBillOpen] = useState(false)
  const [details, setDetails] = useState('')
  const [toast, setToast] = useState('')
  const chime = useChime()
  const statuses = useRef<Record<string, string>>({})
  useEffect(() => {
    for (const o of view?.bill.orders ?? []) {
      const text = ({ ACCEPTED: 'has been accepted', PREPARING: 'is being prepared', READY: 'is ready', SERVED: 'has been served', REJECTED: 'was declined', CANCELLED: 'was cancelled' } as Record<string, string>)[o.status]
      if (text && statuses.current[o.id] && statuses.current[o.id] !== o.status) {
        setToast(`Your order #${o.orderNumber} ${text}`)
        chime.play()
        navigator.vibrate?.(200)
      }
      statuses.current[o.id] = o.status
    }
  }, [view])
  useEffect(() => {
    if (!toast) return
    const id = setTimeout(() => setToast(''), 6000)
    return () => clearTimeout(id)
  }, [toast])
  function toggle(itemId: string, group: Item['modifierGroups'][number], id: string) {
    const cur = picked[itemId] ?? []
    const inGroup = cur.filter((x) => group.options.some((o) => o.id === x))
    const drop = cur.includes(id) ? [id] : inGroup.length >= group.maxSelect ? [inGroup[0]] : []
    setPicked({ ...picked, [itemId]: [...cur.filter((x) => !drop.includes(x)), ...(cur.includes(id) ? [] : [id])] })
  }
  async function run(fn: () => Promise<unknown>, done: string) {
    setBusy(true)
    try { await fn(); setMsg(done) } catch (e) { setMsg((e as Error).message) }
    setBusy(false)
  }

  function addItem(i: Item) {
    const ids = picked[i.id] ?? []
    const missing = i.modifierGroups.find((g) => g.options.filter((o) => ids.includes(o.id)).length < g.minSelect)
    if (missing) {
      // Show the dish in the list, where its choices are.
      setCategory(''); setSearch(i.name)
      setTimeout(() => document.getElementById(`dish-${i.id}`)?.scrollIntoView({ behavior: 'smooth', block: 'center' }), 50)
      return setToast(pick(`Please choose ${missing.name} for ${i.name}`, `${i.nameBn}: ${missing.nameBn} বেছে নিন`))
    }
    const extra = i.modifierGroups.flatMap((g) => g.options).filter((o) => ids.includes(o.id)).reduce((sum, o) => sum + o.price, 0)
    change([...cart, { item: i, optionIds: ids, price: i.price + extra }])
    if (isMainName(i.name)) setOffer(true)
  }

  const menu = data?.flatMap((c) => c.items) ?? []
  const simple = (i: Item) => !i.modifierGroups.some((g) => (g as { minSelect?: number }).minSelect)
  const fries = menu.find((i) => isFries(i) && simple(i))
  const drink = menu.find((i) => isDrinkName(i) && simple(i))

  if (session?.state !== 'member') {
    return <div className="p-6">{session ? pick('Table currently in use. Please ask staff.', 'টেবিলটি ব্যবহার হচ্ছে।') : msg || '…'}
      {session && <form className="mt-4 flex flex-col gap-2" onSubmit={(e) => {
        e.preventDefault()
        const pin = String(new FormData(e.currentTarget).get('pin') ?? '')
        void run(async () => { await api('/api/table/join', { body: { ...table, ...(pin ? { pin } : {}) } }); setSession(await api<Session>('/api/table/session', { body: table })) }, pin ? '' : pick('Request sent to staff', 'স্টাফকে অনুরোধ পাঠানো হয়েছে'))
      }}>
        <input name="pin" inputMode="numeric" pattern="[0-9]{4}" placeholder={pick('4-digit PIN (or leave empty to ask staff)', '৪ সংখ্যার PIN (না জানলে খালি রাখুন)')} className="rounded border p-3" />
        <button disabled={busy} className="rounded bg-brand p-3 text-brand-foreground">{pick('Join table', 'টেবিলে যোগ দিন')}</button>
        <span role="status">{msg}</span>
      </form>}</div>
  }
  return (
    <main className="mx-auto max-w-lg p-4 pb-48">
      <header className="relative -mx-4 -mt-4">
        <span className="absolute right-3 top-3 rounded-full bg-white px-3 py-1 text-sm font-bold text-black shadow">Table {session.tableNumber}</span>
        <div className="h-9" />
      </header>
      {toast && <button role="status" onClick={() => setToast('')} className="fixed inset-x-4 top-4 z-30 rounded-xl bg-green-700 p-3 text-sm font-bold text-white shadow-lg">🔔 {toast} ✕</button>}
      {billOpen && view && <RunningBill bill={view.bill} onClose={() => setBillOpen(false)} onRequest={() => run(() => api('/api/table/alert', { body: { ...table, kind: 'bill' } }), 'Final bill requested. Staff are on the way.')} busy={busy} message={msg} />}
      <div className="mt-2 flex gap-2 text-sm">
        <button className="flex-1 rounded-xl border bg-card p-2 font-bold" onClick={() => setBillOpen(true)}>🧾 My orders and bill</button>
        <button className="rounded-xl border bg-card px-3" aria-pressed={chime.enabled} onClick={chime.enabled ? chime.disable : chime.enable}>{chime.enabled ? '🔔' : '🔕'}</button>
      </div>
      {data && <Showcase dishes={[...menu].filter((i) => i.imageUrl).sort((a, b) => Number(!!popular?.includes(b.id)) - Number(!!popular?.includes(a.id))).slice(0, 10)} count={(id) => cart.filter((l) => l.item.id === id).length} onAdd={addItem} />}
      {session.pin && <p className="text-sm">PIN: {session.pin}</p>}
      {view?.bill.status === 'PAID' && <Rate billId={session.billId} />}
      {building && table && <Builder table={table} onClose={() => setBuilding(false)} />}
      <button className="mt-2 w-full rounded-full bg-[#d9231c] p-3 font-bold text-white" onClick={() => setBuilding(true)}>🍗 {pick('Build your platter', 'নিজের প্ল্যাটার বানান')}</button>
      <div className="mt-3 grid grid-cols-4 gap-2 text-xs">
        {([['waiter', '🛎️', 'Waiter', 'ওয়েটার'], ['water', '💧', 'Water', 'পানি'], ['bill', '🧾', 'Bill', 'বিল'], ['clean', '🧽', 'Clean', 'পরিষ্কার']] as const).map(([kind, icon, en, bn]) => (
          <button key={kind} disabled={busy} className="rounded-xl border bg-card p-2" onClick={() => run(() => api('/api/table/alert', { body: { ...table, kind } }), pick('Staff notified', 'স্টাফকে জানানো হয়েছে'))}>{icon}<br />{pick(en, bn)}</button>
        ))}
      </div>
      {view?.bill.orders.map((o) => {
        const at = ({ PLACED: 0, ACCEPTED: 0, PREPARING: 1, READY: 2, SERVED: 3, COMPLETED: 3 } as Record<string, number>)[o.status]
        return (
          <div key={o.id} className="mt-3 rounded-xl border bg-card p-3 text-xs">
            <b>#{o.orderNumber}</b>
            {at === undefined ? <span> {pick('Cancelled', 'বাতিল')}</span> : <div className="mt-2 grid grid-cols-4 text-center">{[['Received', 'গৃহীত'], ['Preparing', 'রান্না হচ্ছে'], ['Ready', 'তৈরি'], ['Served', 'পরিবেশিত']].map(([en, bn], n) => <span key={en} className={n <= at ? 'font-bold text-green-700' : 'opacity-40'}>{n <= at ? '✅' : '○'}<br />{pick(en, bn)}</span>)}</div>}
          </div>
        )
      })}
      <input type="search" value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search dishes and drinks" aria-label="Search" className="mt-4 w-full rounded-xl border bg-card p-3" />
      <div className="sticky top-0 z-10 -mx-4 flex gap-2 overflow-x-auto bg-background px-4 py-2">
        {[{ id: '', name: 'All' }, ...(data ?? [])].map((c) => <button key={c.id} aria-pressed={category === c.id} onClick={() => setCategory(c.id)} className={`whitespace-nowrap rounded-full border px-4 py-1.5 text-sm font-bold ${category === c.id ? 'bg-[#d9231c] text-white' : 'bg-card'}`}>{c.name}</button>)}
      </div>
      <Chat billId={session.billId} />
      {!search && !category && !!popular?.length && <section className="mt-3"><h2 className="font-bold">🔥 {pick('Popular', 'জনপ্রিয়')}</h2>
        <div className="mt-1 flex gap-2 overflow-x-auto">{popular.map((id) => menu.find((i) => i.id === id)).map((i) => i && <button key={i.id} className="w-32 shrink-0 rounded-xl border bg-card p-2 text-left text-sm" onClick={() => setSearch(i.name)}>{i.imageUrl && <img src={i.imageUrl} alt="" className="mb-1 h-20 w-full rounded-lg object-cover" />}<b>{pick(i.name, i.nameBn)}</b><br />{money(i.price)}</button>)}</div>
      </section>}
      {data?.filter((c) => !category || c.id === category).map((c) => ({ ...c, items: c.items.filter((i) => `${i.name} ${i.nameBn}`.toLowerCase().includes(search.trim().toLowerCase())) })).filter((c) => c.items.length).map((c) => (
        <section key={c.id} className="mt-6">
          <h2 className="font-bold">{pick(c.name, c.nameBn)}</h2>
          {c.items.map((i) => (
            <div key={i.id} id={`dish-${i.id}`} className="border-b py-3">
              <div className="flex items-start justify-between gap-3">
                <div className="flex-1"><b>{i.name}</b><div className="font-bold">{money(i.price)}</div>
                  {i.description && <><button className="text-xs underline opacity-70" aria-expanded={details === i.id} onClick={() => setDetails(details === i.id ? '' : i.id)}>{details === i.id ? 'Hide details' : 'Tap for details'}</button>{details === i.id && <p className="text-sm opacity-70">{i.description}</p>}</>}
                </div>
                <div className="flex flex-col items-center">
                  {i.imageUrl && <img src={i.imageUrl} alt="" className="size-24 rounded-xl object-cover" />}
                  {(() => {
                    const count = cart.filter((l) => l.item.id === i.id).length
                    const add = () => addItem(i)
                    const box = `${i.imageUrl ? '-mt-4' : ''} relative rounded-lg border border-[#d9231c] bg-white text-sm font-extrabold text-[#d9231c] shadow`
                    if (!count) return <button className={`${box} px-6 py-1.5`} onClick={add}>ADD</button>
                    return <div className={`${box} flex items-center`}>
                      <button aria-label={`Remove one ${i.name}`} className="px-3 py-1.5" onClick={() => { const n = cart.map((l) => l.item.id).lastIndexOf(i.id); change(cart.filter((_, x) => x !== n)) }}>−</button>
                      <span>{count}</span>
                      <button aria-label={`Add one ${i.name}`} className="px-3 py-1.5" onClick={add}>+</button>
                    </div>
                  })()}
                </div>
              </div>
              {i.modifierGroups.map((g) => (
                <div key={g.id} className="mt-2 flex flex-wrap gap-2 text-sm"><span>{pick(g.name, g.nameBn)}:</span>
                  {g.options.map((o) => <label key={o.id}><input type="checkbox" checked={picked[i.id]?.includes(o.id) ?? false} onChange={() => toggle(i.id, g, o.id)} /> {pick(o.name, o.nameBn)}{o.price > 0 && ` +${money(o.price)}`}</label>)}
                </div>
              ))}
            </div>
          ))}
        </section>
      ))}
      <footer className="fixed inset-x-0 bottom-0 max-h-[60vh] overflow-y-auto border-t bg-card p-3">
        {cart.map((l, n) => <div key={n} className="flex justify-between text-sm"><span>{pick(l.item.name, l.item.nameBn)} {money(l.price)}</span><button onClick={() => change(cart.filter((_, x) => x !== n))}>{pick('Remove', 'বাদ')}</button></div>)}
        {offer && cart.length > 0 && fries && drink && <div className="my-2 flex gap-2">
          <button className="flex-1 rounded-lg border-2 border-brand p-2 text-sm font-bold" onClick={() => { change([...cart, ...[fries, drink].map((x) => ({ item: x, optionIds: [], price: x.price }))]); setOffer(false) }}>{pick('Make it a meal?', 'মিল বানাবেন?')} +{fries.name}, {drink.name} ({money(fries.price + drink.price)})</button>
          <button aria-label="Close" onClick={() => setOffer(false)}>✕</button>
        </div>}
        <p role="status">{msg}</p>
        <WalletPay billId={session.billId} />
        <div className="flex gap-2">
          <button disabled={busy || !cart.length} className="flex-1 rounded bg-brand p-3 text-brand-foreground disabled:opacity-50" onClick={() => run(async () => {
            await api('/api/orders', { body: { mode: 'DINE_IN', idempotencyKey: key, dineIn: table, lines: cart.map((l) => ({ kind: 'item', menuItemId: l.item.id, qty: 1, optionIds: l.optionIds })) } })
            change([]); setPicked({})
          }, pick('Order sent', 'অর্ডার পাঠানো হয়েছে'))}>{pick('Order', 'অর্ডার দিন')} {money(cart.reduce((s, l) => s + l.price, 0))}</button>
          <button disabled={busy} className="rounded border p-3" onClick={() => run(() => api(`/api/bills/${session.billId}/pay`, { body: { method: 'CASH' } }), pick('Bill requested', 'বিল চাওয়া হয়েছে'))}>{pick('Pay cash', 'ক্যাশ বিল')}</button>
        </div>
      </footer>
    </main>
  )
}

function Chat({ billId }: { billId: string }) {
  const [open, setOpen] = useState(false)
  const { data, mutate } = useSWR<{ id: string; sender: string; body: string }[]>(open ? `/api/bills/${billId}/chat` : null, fetcher, { refreshInterval: 4000 })
  const [error, setError] = useState('')
  return (
    <div className="my-2">
      <button className="w-full rounded-xl border bg-card p-2 text-sm font-bold" onClick={() => setOpen(!open)}>💬 Chat with staff</button>
      {open && <div className="mt-2 rounded-xl border bg-card p-3 text-sm">
        {data?.map((m) => <p key={m.id} className={m.sender === 'CUSTOMER' ? 'text-right' : ''}>{m.body}</p>)}
        <form className="mt-2 flex gap-2" onSubmit={async (e) => {
          e.preventDefault()
          const f = e.currentTarget
          try { await api(`/api/bills/${billId}/chat`, { body: { body: new FormData(f).get('body') } }); f.reset(); setError(''); await mutate() } catch (x) { setError((x as Error).message) }
        }}><input name="body" required maxLength={500} placeholder="Type a message" className="min-w-0 flex-1 rounded border p-2" /><button className="rounded bg-brand px-3 text-brand-foreground">Send</button></form>
        <p role="alert">{error}</p>
      </div>}
    </div>
  )
}

function RunningBill({ bill, onClose, onRequest, busy, message }: { bill: CustomerBill; onClose: () => void; onRequest: () => void; busy: boolean; message: string }) {
  const { money } = useLang()
  const items = bill.orders.filter((o) => o.status !== 'REJECTED' && o.status !== 'CANCELLED').flatMap((o) => o.items)
  const row = (label: string, value: number) => <div className="flex justify-between"><span>{label}</span><span>{money(value)}</span></div>
  return (
    <div role="dialog" aria-modal="true" aria-label="Running bill" className="fixed inset-0 z-20 flex items-center justify-center bg-black/50 p-4">
      <div className="max-h-full w-full max-w-sm overflow-y-auto rounded-2xl bg-white p-4 text-sm text-black">
        <div className="flex justify-between"><b>{bill.status === 'PAID' ? 'Receipt' : 'Running bill'} · Table {bill.tableNumber}</b><button aria-label="Close" onClick={onClose}>✕</button></div>
        <div className="my-3 space-y-1">{items.length ? items.map((i) => <div key={i.id} className="flex justify-between"><span>{i.qty} × {i.name}</span><span>{money(i.lineTotal)}</span></div>) : <p>Nothing ordered yet.</p>}</div>
        <div className="border-t pt-2">
          {row('Subtotal', bill.subtotal)}
          {bill.serviceCharge > 0 && row('Service charge', bill.serviceCharge)}
          {bill.vat > 0 && row('VAT', bill.vat)}
          {bill.discount > 0 && row('Discount', -bill.discount)}
          <div className="font-extrabold">{row('Total', bill.total)}</div>
        </div>
        {bill.status === 'PAID' ? <p className="mt-3 text-center font-bold text-green-700">Paid. Thank you!</p>
          : bill.total > 0 && <button disabled={busy} className="mt-3 w-full rounded-xl bg-[#d9231c] p-3 font-bold text-white disabled:opacity-50" onClick={onRequest}>Request checkout / final bill</button>}
        <p role="status" className="mt-2 text-center">{message}</p>
      </div>
    </div>
  )
}

type Wallet = { method: string; number: string; label: string; qrUrl: string | null }

function WalletPay({ billId }: { billId: string }) {
  const { pick } = useLang()
  const { data } = useSWR<{ wallets: Wallet[] }>('/api/settings', fetcher)
  const [method, setMethod] = useState('')
  const [msg, setMsg] = useState('')
  const wallet = data?.wallets.find((w) => w.method === method)
  if (!data?.wallets.length) return null
  return (
    <div className="my-2 text-sm">
      <div className="flex gap-2">{data.wallets.map((w) => <button key={w.method} className="rounded border px-3 py-1" onClick={() => setMethod(method === w.method ? '' : w.method)}>{w.method}</button>)}</div>
      {wallet && (
        <form className="mt-2 flex flex-col gap-2" onSubmit={async (e) => {
          e.preventDefault()
          try {
            await api(`/api/bills/${billId}/pay`, { body: { method, ...Object.fromEntries(new FormData(e.currentTarget)) } })
            setMsg(pick('Submitted. Waiting for verification.', 'জমা হয়েছে। যাচাই করা হচ্ছে।'))
          } catch (x) { setMsg((x as Error).message) }
        }}>
          <p>{wallet.label}: <b>{wallet.number}</b> <button type="button" className="underline" onClick={() => navigator.clipboard.writeText(wallet.number)}>{pick('Copy', 'কপি')}</button></p>
          {wallet.qrUrl && <img src={wallet.qrUrl} alt="" className="w-32" />}
          <input name="senderNumber" required placeholder={pick('Your wallet number', 'যে নম্বর থেকে পাঠিয়েছেন')} className="rounded border p-2" />
          <input name="trxId" required placeholder="TrxID" className="rounded border p-2" />
          <button className="rounded bg-brand p-2 text-brand-foreground">{pick('Submit payment', 'পেমেন্ট জমা দিন')}</button>
        </form>
      )}
      <p role="status">{msg}</p>
    </div>
  )
}
