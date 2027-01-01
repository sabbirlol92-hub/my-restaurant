'use client'
import { useEffect, useState } from 'react'
import useSWR from 'swr'
import { api, fetcher, newIdempotencyKey } from '@/lib/api-client'
import { LangProvider, LangToggle, useLang } from '@/components/customer/lang-provider'

type Option = { id: string; name: string; nameBn: string; price: number }
type Item = { id: string; name: string; nameBn: string; price: number; imageUrl: string | null
  modifierGroups: { id: string; name: string; nameBn: string; maxSelect: number; options: Option[] }[] }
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
  useEffect(() => {
    const q = new URLSearchParams(location.search)
    const t = { tableId: q.get('table') ?? '', token: q.get('token') ?? '' }
    setTable(t); setKey(newIdempotencyKey())
    api<Session>('/api/table/session', { body: t }).then(setSession).catch((e) => setMsg(e.message))
  }, [])

  const change = (c: Line[]) => { setCart(c); setKey(newIdempotencyKey()) }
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

  if (session?.state !== 'member') {
    return <p className="p-6">{session ? pick('Table currently in use. Please ask staff.', 'টেবিলটি ব্যবহার হচ্ছে। স্টাফকে জানান।') : msg || '…'}</p>
  }
  return (
    <main className="mx-auto max-w-lg p-4 pb-48">
      <header className="flex items-center justify-between"><h1 className="text-xl font-bold">{pick('Table', 'টেবিল')} {session.tableNumber}</h1><LangToggle /></header>
      {session.pin && <p className="text-sm">PIN: {session.pin}</p>}
      {data?.map((c) => (
        <section key={c.id} className="mt-6">
          <h2 className="font-bold">{pick(c.name, c.nameBn)}</h2>
          {c.items.map((i) => (
            <div key={i.id} className="border-b py-3">
              <div className="flex items-center gap-3">
                {i.imageUrl && <img src={i.imageUrl} alt="" className="size-16 rounded object-cover" />}
                <div className="flex-1">{pick(i.name, i.nameBn)}<div>{money(i.price)}</div></div>
                <button className="rounded bg-brand px-4 py-2 text-brand-foreground" onClick={() => {
                  const ids = picked[i.id] ?? []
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
      <footer className="fixed inset-x-0 bottom-0 max-h-[60vh] overflow-y-auto border-t bg-card p-3">
        {cart.map((l, n) => <div key={n} className="flex justify-between text-sm"><span>{pick(l.item.name, l.item.nameBn)} {money(l.price)}</span><button onClick={() => change(cart.filter((_, x) => x !== n))}>{pick('Remove', 'বাদ')}</button></div>)}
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
