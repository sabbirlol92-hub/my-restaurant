'use client'
import { useEffect, useState } from 'react'
import { api, fetcher } from '@/lib/api-client'

type Group = { name: string; required: boolean; maxSelect: number; text: string }

export function AddonEditor({ item, onClose }: { item: { id: string; name: string }; onClose: () => void }) {
  const [groups, setGroups] = useState<Group[]>()
  const [error, setError] = useState('')
  useEffect(() => {
    fetcher(`/api/admin/addons?itemId=${item.id}`).then((r: any) => setGroups(r.map((g: any) => ({ name: g.name, required: g.minSelect > 0, maxSelect: g.maxSelect, text: g.options.map((o: any) => `${o.name} = ${o.price / 100}`).join('\n') })))).catch((e: Error) => setError(e.message))
  }, [item.id])
  const set = (n: number, patch: Partial<Group>) => setGroups(groups!.map((g, x) => (x === n ? { ...g, ...patch } : g)))
  function save() {
    const body = { itemId: item.id, groups: groups!.map(({ text, ...g }) => ({ ...g, options: text.split('\n').filter((l) => l.trim()).map((l) => { const [name, price] = l.split('='); return { name: name.trim(), price: Math.round(Number(price?.trim() || 0) * 100) } }) })) }
    api('/api/admin/addons', { body }).then(onClose).catch((e: Error) => setError(e.message))
  }
  return (
    <div role="dialog" aria-modal="true" className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-3">
      <div className="flex max-h-full w-full max-w-md flex-col gap-2 overflow-y-auto rounded-2xl bg-white p-4">
        <b className="text-lg">Add-ons: {item.name}</b>
        {!groups && !error && <p>Loading…</p>}
        {groups?.map((g, n) => (
          <div key={n} className="flex flex-col gap-2 rounded-xl border p-2">
            <input value={g.name} onChange={(e) => set(n, { name: e.target.value })} placeholder="Group name, e.g. Drinks" />
            <textarea rows={4} value={g.text} onChange={(e) => set(n, { text: e.target.value })} placeholder={'One per line: name = price\nCoke = 40\nExtra cheese = 30'} />
            <label className="text-sm"><input type="checkbox" checked={g.required} onChange={(e) => set(n, { required: e.target.checked })} /> Customer must choose</label>
            <label className="text-sm">Maximum choices <input type="number" min={1} max={20} value={g.maxSelect} onChange={(e) => set(n, { maxSelect: Number(e.target.value) })} className="w-20" /></label>
            <button className="text-sm text-red-700" onClick={() => setGroups(groups.filter((_, x) => x !== n))}>Remove group</button>
          </div>
        ))}
        {groups && <button className="font-bold underline" onClick={() => setGroups([...groups, { name: '', required: false, maxSelect: 1, text: '' }])}>+ Add group</button>}
        <p role="alert" className="text-sm text-red-700">{error}</p>
        <div className="flex gap-3"><button disabled={!groups} className="rounded bg-brand px-4 py-2 text-brand-foreground disabled:opacity-50" onClick={save}>Save</button><button onClick={onClose}>Cancel</button></div>
      </div>
    </div>
  )
}
