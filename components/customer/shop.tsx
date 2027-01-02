'use client'
import { useState } from 'react'
import useSWR from 'swr'
import { api, fetcher, newIdempotencyKey } from '@/lib/api-client'
import { InstallButton } from '@/components/customer/install-button'
import { Showcase } from '@/components/customer/showcase'
import { LangProvider, LangToggle, useLang } from '@/components/customer/lang-provider'

type Option = { id: string; name: string; nameBn: string; price: number }
type Item = { id: string; name: string; nameBn: string; price: number; imageUrl: string | null
  modifierGroups: { id: string; name: string; nameBn: string; minSelect: number; maxSelect: number; options: Option[] }[] }
type Cat = { id: string; name: string; nameBn: string; items: Item[] }
type Line = { item: Item; optionIds: string[]; price: number }
type Zone = { id: string; name: string; nameBn: string; fee: number }
const input = 'rounded border p-2'

export default function Page() {
  return <LangProvider initial="bn"><Shop /></LangProvider>
}

function Shop() {
  const { pick, money } = useLang()
  const { data } = useSWR<Cat[]>('/api/menu', fetcher)
  const { data: zones } = useSWR<Zone[]>('/api/zones', fetcher)
  const { data: pay } = useSWR<{ online: boolean; cash: boolean; wallets: { method: string; number: string }[] }>('/api/settings', fetcher)
  const [cart, setCart] = useState<Line[]>([])
  const [picked, setPicked] = useState<Record<string, string[]>>({})
  const [key, setKey] = useState(() => '')
  const [mode, setMode] = useState('DELIVERY')
  const [method, setMethod] = useState('CASH')
  const [msg, setMsg] = useState('')
  const [busy, setBusy] = useState(false)
  // Order already placed, wallet payment not yet accepted.
  const [pending, setPending] = useState<{ billId: string; key: string }>()
  const change = (c: Line[]) => { setCart(c); setKey(newIdempotencyKey()); setPending(undefined) }
  function toggle(itemId: string, group: Item['modifierGroups'][number], id: string) {
    const cur = picked[itemId] ?? []
    const inGroup = cur.filter((x) => group.options.some((o) => o.id === x))
    const drop = cur.includes(id) ? [id] : inGroup.length >= group.maxSelect ? [inGroup[0]] : []
    setPicked({ ...picked, [itemId]: [...cur.filter((x) => !drop.includes(x)), ...(cur.includes(id) ? [] : [id])] })
  }

  async function checkout(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault()
    const f = Object.fromEntries(new FormData(e.currentTarget)) as Record<string, string>
    const idem = key || newIdempotencyKey()
    setKey(idem); setBusy(true)
    try {
      const customer = mode === 'DELIVERY'
        ? { name: f.name, phone: f.phone, address: f.address, zoneId: f.zoneId }
        : { name: f.name, phone: f.phone, pickupTime: new Date(Date.now() + Number(f.minutes) * 60000).toISOString() }
      const r = pending ?? await api<{ billId: string; key: string }>('/api/orders', { body: { mode, idempotencyKey: idem, paymentMethod: method, customer, lines: cart.map((l) => ({ kind: 'item', menuItemId: l.item.id, qty: 1, optionIds: l.optionIds })) } })
      if (method !== 'CASH') setPending(r)
      // A retry that switches to cash must tell the server too, or the kitchen never sees the order.
      if (method !== 'CASH' || pending) await api(`/api/bills/${r.billId}/pay`, { body: { key: r.key, method, senderNumber: f.senderNumber, trxId: f.trxId } })
      setCart([]); setPicked({}); setKey(''); setPending(undefined)
      setMsg(pick('Order received. We will call you if needed.', 'অর্ডার পেয়েছি। প্রয়োজনে আমরা ফোন করব।'))
    } catch (x) { setMsg((x as Error).message) }
    setBusy(false)
  }
  const wallet = pay?.wallets.find((w) => w.method === method)

  if (!pay?.online) {
    return (
      <main className="mx-auto max-w-lg p-6 text-center">
        <h1 className="text-2xl font-bold">{pick('Shorshe Kitchen', 'সর্ষে কিচেন')}</h1>
        <p className="mt-4">{pay ? pick('Online ordering is closed right now. Dining in? Scan the table QR.', 'অনলাইন অর্ডার এখন বন্ধ আছে। রেস্টুরেন্টে বসলে টেবিলের QR স্ক্যান করুন।') : '…'}</p>
      </main>
    )
  }

  return (
    <main className="mx-auto max-w-lg p-4">
      <header className="flex items-center justify-between"><InstallButton /><LangToggle /></header>
      {data && <>
      <Showcase dishes={(data?.flatMap((c) => c.items) ?? []).filter((i) => i.imageUrl).slice(0, 10)} count={(id) => cart.filter((l) => l.item.id === id).length} onAdd={(i) => {
        // Dishes with required choices are picked in the list below.
        if (i.modifierGroups.some((g) => g.minSelect > 0)) return document.getElementById(`dish-${i.id}`)?.scrollIntoView({ behavior: 'smooth', block: 'center' })
        change([...cart, { item: i, optionIds: [], price: i.price }])
      }} />
      </>}
      <p className="text-sm text-muted-foreground">{pick('Order online. Dining in? Scan the table QR.', 'অনলাইনে অর্ডার করুন। রেস্টুরেন্টে বসলে টেবিলের QR স্ক্যান করুন।')}</p>
      {data?.map((c) => (
        <section key={c.id} className="mt-6">
          <h2 className="font-bold">{pick(c.name, c.nameBn)}</h2>
          {c.items.map((i) => (
            <div key={i.id} id={`dish-${i.id}`} className="border-b py-3">
              <div className="flex items-center gap-3">
                {i.imageUrl && <img src={i.imageUrl} alt="" className="size-16 rounded object-cover" />}
                <div className="flex-1">{pick(i.name, i.nameBn)}<div>{money(i.price)}</div></div>
                <button className="rounded bg-brand px-4 py-2 text-brand-foreground" onClick={() => {
                  const ids = picked[i.id] ?? []
                  const missing = i.modifierGroups.find((g) => g.options.filter((o) => ids.includes(o.id)).length < g.minSelect)
                  if (missing) return setMsg(pick(`Please choose ${missing.name} for ${i.name}`, `${i.nameBn}: ${missing.nameBn} বেছে নিন`))
                  setMsg('')
                  const extra = i.modifierGroups.flatMap((g) => g.options).filter((o) => ids.includes(o.id)).reduce((s, o) => s + o.price, 0)
                  change([...cart, { item: i, optionIds: ids, price: i.price + extra }])
                }}>{pick('Add', 'যোগ')}</button>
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

      <p role="status" className="my-4 font-bold">{msg}</p>
      {cart.length > 0 && (
        <form onSubmit={checkout} className="mt-4 flex flex-col gap-2 rounded-lg border p-3">
          {cart.map((l, n) => <div key={n} className="flex justify-between text-sm"><span>{pick(l.item.name, l.item.nameBn)} {money(l.price)}</span><button type="button" onClick={() => change(cart.filter((_, x) => x !== n))}>{pick('Remove', 'বাদ')}</button></div>)}
          <p className="font-bold">{pick('Food total', 'খাবারের দাম')}: {money(cart.reduce((s, l) => s + l.price, 0))}</p>
          <p className="text-sm">{pick('VAT and delivery charge are added to the final bill.', 'চূড়ান্ত বিলে ভ্যাট ও ডেলিভারি চার্জ যোগ হবে।')}</p>
          <select value={mode} disabled={!!pending} onChange={(e) => { setMode(e.target.value); setKey('') }} className={input}><option value="DELIVERY">{pick('Home delivery', 'হোম ডেলিভারি')}</option><option value="PICKUP">{pick('Pickup', 'নিজে এসে নেব')}</option></select>
          <input name="name" required placeholder={pick('Your name', 'আপনার নাম')} className={input} />
          <input name="phone" required inputMode="tel" placeholder="01XXXXXXXXX" className={input} />
          {mode === 'DELIVERY' ? (<>
            <select name="zoneId" required className={input}><option value="">{pick('Delivery area', 'ডেলিভারি এরিয়া')}</option>{zones?.map((z) => <option key={z.id} value={z.id}>{pick(z.name, z.nameBn)} (+{money(z.fee)})</option>)}</select>
            <textarea name="address" required minLength={10} placeholder={pick('Full address', 'পূর্ণ ঠিকানা')} className={input} />
          </>) : (
            <select name="minutes" className={input}>{[30, 60, 120].map((m) => <option key={m} value={m}>{m} {pick('minutes from now', 'মিনিট পর')}</option>)}</select>
          )}
          <select value={method} onChange={(e) => { setMethod(e.target.value); if (!pending) setKey('') }} className={input}><option value="CASH">{pick('Cash', 'ক্যাশ')}</option>{pay?.wallets.map((w) => <option key={w.method}>{w.method}</option>)}</select>
          {wallet && (<>
            <p>{pick('Send money to', 'টাকা পাঠান')}: <b>{wallet.number}</b></p>
            {pending && <p className="text-sm font-bold">{pick('Your order is saved. Correct the payment details and submit again.', 'অর্ডার জমা আছে। পেমেন্টের তথ্য ঠিক করে আবার জমা দিন।')}</p>}
            <input name="senderNumber" required placeholder={pick('Your wallet number', 'যে নম্বর থেকে পাঠিয়েছেন')} className={input} />
            <input name="trxId" required placeholder="TrxID" className={input} />
          </>)}
          <button disabled={busy} className="rounded bg-brand p-3 font-bold text-brand-foreground">{pick('Place order', 'অর্ডার করুন')}</button>
        </form>
      )}
    </main>
  )
}
