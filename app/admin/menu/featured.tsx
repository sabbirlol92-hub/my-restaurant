'use client'
import { useState } from 'react'
import useSWR from 'swr'
import { api, fetcher } from '@/lib/api-client'

type Item = { id: string; name: string; imageUrl: string | null; featured: boolean; badge: string; active: boolean }

export function Featured() {
  const { data, mutate } = useSWR<{ categories: { items: Item[] }[] }>('/api/admin', fetcher)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const items = data?.categories.flatMap((c) => c.items).filter((i) => i.active) ?? []

  async function toggle(i: Item) {
    setBusy(true)
    setError('')
    try {
      await api('/api/admin', { body: { action: 'item', id: i.id, featured: !i.featured } })
      await mutate()
    } catch (x) { setError((x as Error).message) }
    setBusy(false)
  }

  async function setBadge(id: string, badge: string) {
    setError('')
    try {
      await api('/api/admin', { body: { action: 'item', id, badge } })
      await mutate()
    } catch (x) { setError((x as Error).message) }
  }

  return (
    <section className="my-6 rounded-lg border p-4">
      <h2 className="text-lg font-bold">উপরের স্লাইডারে কোন খাবার দেখাবে ({items.filter((i) => i.featured).length}টি বাছাই করা)</h2>
      <p className="text-sm text-muted-foreground">খাবারের নামে চাপ দিলে যোগ বা বাদ হবে। ছবি ছাড়া খাবার স্লাইডারে দেখায় না। কিছু বাছাই না করলে প্রথম ৬টি দেখাবে।</p>
      <div className="mt-3 flex flex-wrap gap-2">
        {items.map((i) => (
          <button key={i.id} type="button" aria-pressed={i.featured} disabled={busy || (!i.imageUrl && !i.featured)} onClick={() => toggle(i)} className={`rounded-full border px-3 py-2 text-sm font-bold disabled:opacity-40 ${i.featured ? 'bg-brand text-brand-foreground' : ''}`}>
            {i.featured ? '✓ ' : ''}{i.name}{i.imageUrl ? '' : ' (ছবি নেই)'}
          </button>
        ))}
      </div>
      <h2 className="mt-5 text-lg font-bold">খাবারের ব্যাজ</h2>
      <div className="mt-2 grid gap-2 sm:grid-cols-2">
        {items.map((i) => (
          <label key={i.id} className="flex items-center justify-between gap-2 text-sm">{i.name}
            <select value={i.badge} onChange={(e) => setBadge(i.id, e.target.value)} className="rounded border p-2">
              <option value="">কোনোটি না</option><option value="BEST">Best seller</option><option value="NEW">New</option><option value="SPICY">ঝাল</option>
            </select>
          </label>
        ))}
      </div>
      {error && <p role="alert" className="mt-2 text-sm text-red-600">{error}</p>}
    </section>
  )
}
