'use client'
import { Toppings } from './toppings'
import { Featured } from './featured'
import { useState } from 'react'
import useSWR from 'swr'
import { AddonEditor } from '@/components/addon-editor'
import { api, fetcher } from '@/lib/api-client'

type Row = Record<string, any>
type Data = { categories: Row[]; combos: Row[] }
type Edit = { entity: keyof typeof forms; id?: string; parentId?: string; values: Row }

const names = [['name', 'Name']]
const about = [['description', 'Description']]
const show = ['active', 'Visible', 'bool']
const order = ['sort', 'Order (lower shows first)', 'number']
const forms = {
  category: [...names, ['imageUrl', 'Section cover photo', 'image'], order, show],
  item: [...names, ...about, ['price', 'Price (৳)', 'money'], ['imageUrl', 'Image', 'image'], ['dailyStock', 'Portions per day (0 = no tracking)', 'number'], order, ['inStock', 'In stock', 'bool'], show],
  combo: [...names, ...about, ['basePrice', 'Base price (৳)', 'money'], ['imageUrl', 'Image', 'image'], show],
  step: [...names, ['minSelect', 'Minimum choices (1 or more = required)', 'number'], ['maxSelect', 'Maximum choices', 'number'], order],
  option: [...names, ['price', 'Extra price (৳)', 'money'], ['layerImageUrl', 'Tray image (transparent PNG)', 'image'], order, ['active', 'In stock', 'bool']],
}
const blank: Row = { dailyStock: 0, name: '', nameBn: '', description: '', descriptionBn: '', price: 0, basePrice: 0, imageUrl: '', layerImageUrl: '', sort: 0, minSelect: 0, maxSelect: 1, active: true, inStock: true }
const input = 'w-full rounded border p-2'
const button = 'rounded bg-brand px-3 py-2 text-brand-foreground disabled:opacity-50'

export default function Menu() {
  const { data, error, mutate } = useSWR<Data>('/api/admin', fetcher)
  const [edit, setEdit] = useState<Edit>()
  const [busy, setBusy] = useState(false)
  const [addons, setAddons] = useState<{ id: string; name: string }>()
  async function send(body: Row) {
    setBusy(true)
    try { await api('/api/admin', { body }); await mutate(); return true } catch (e) { alert((e as Error).message); return false } finally { setBusy(false) }
  }
  function open(entity: Edit['entity'], row?: Row, parentId?: string) {
    const values = Object.fromEntries(forms[entity].map(([k, , type]) => {
      const v = row?.[k] ?? blank[k]
      return [k, type === 'money' ? v / 100 : v ?? '']
    }))
    setEdit({ entity, id: row?.id, parentId, values })
  }
  const set = (k: string, v: unknown) => setEdit((e) => e && { ...e, values: { ...e.values, [k]: v } })
  async function upload(k: string, file?: File) {
    if (!file) return
    setBusy(true)
    const form = new FormData()
    form.set('action', 'file'); form.set('file', file)
    try {
      const res = await fetch('/api/admin/storage', { method: 'POST', body: form, headers: { 'x-rq': '1' } })
      const out = await res.json().catch(() => ({}))
      if (!res.ok) throw new Error(out.error ?? 'Upload failed')
      set(k, out.url)
    } catch (e) { alert((e as Error).message) }
    setBusy(false)
  }
  async function submit(e: React.FormEvent) {
    e.preventDefault()
    if (!edit) return
    const values = Object.fromEntries(forms[edit.entity].map(([k, , type]) => {
      const v = edit.values[k]
      return [k, type === 'money' ? Math.round(Number(v) * 100) : type === 'number' ? Number(v) : v]
    }))
    if (await send({ action: 'save', entity: edit.entity, id: edit.id, parentId: edit.parentId, data: { ...values, nameBn: values.name, descriptionBn: values.description } })) setEdit(undefined)
  }
  const line = (entity: Edit['entity'], row: Row, extra: string, remove: Row) => (
    <div className={`mb-2 flex items-center gap-3 rounded-xl border p-2 ${edit?.id === row.id ? 'ring-2 ring-brand' : ''}`}>
      {(entity === 'item' || entity === 'combo') && (row.imageUrl ? <img src={row.imageUrl} alt="" className="size-20 rounded-lg object-cover" /> : <button className="size-20 rounded-lg bg-orange-100 text-xs font-bold" onClick={() => open(entity, row)}>+<br />Add photo</button>)}
      {entity === 'option' && (row.layerImageUrl ? <img src={row.layerImageUrl} alt="" className="size-14 rounded-full object-cover" /> : <button className="size-14 rounded-full bg-orange-100 text-xs font-bold" onClick={() => open(entity, row)}>+ Photo</button>)}
      <span className="flex-1 font-bold">{row.name}<span className="block text-sm font-normal text-green-800">{extra}{row.active === false && ' (hidden)'}</span></span>
      {(entity === 'item' || entity === 'option' || entity === 'combo') && (() => {
        const key = entity === 'item' ? 'inStock' : 'active'
        return <button disabled={busy} aria-pressed={row[key]} className={`rounded-full px-3 py-1 text-sm font-bold disabled:opacity-50 ${row[key] ? 'bg-green-100 text-green-800' : 'bg-red-100 text-red-800'}`}
          onClick={() => void send({ action: 'save', entity, id: row.id, data: { ...row, [key]: !row[key], imageUrl: row.imageUrl ?? '', layerImageUrl: row.layerImageUrl ?? '' } })}>● {row[key] ? 'Available' : 'Sold out'}</button>
      })()}
      {entity === 'item' && <button className="underline" onClick={() => setAddons({ id: row.id, name: row.name })}>Add-ons</button>}
      <button className="underline" onClick={() => open(entity, row)}>Edit</button>
      <button className="text-red-700" onClick={() => { if (confirm(`Delete ${row.name}?`)) void send(remove) }}>Delete</button>
    </div>
  )
  const add = (label: string, entity: Edit['entity'], parentId?: string) => <button className="py-2 text-sm font-bold underline" onClick={() => open(entity, undefined, parentId)}>+ {label}</button>

  if (error) return <p className="p-4">{error.message} <a className="underline" href="/admin/login">Sign in</a></p>
  if (!data) return <p className="p-4">Loading…</p>
  return (
    <main className="wide grid items-start gap-6 lg:grid-cols-[1fr_26rem]">
      <div>
      <h1 className="text-2xl font-bold">Food and drinks</h1>
      {add('Add category', 'category')}
      {data.categories.map((c) => (
        <section key={c.id} className="mt-4">
          <div className="font-bold">{line('category', c, '', { action: 'deleteCategory', id: c.id })}</div>
          {c.items.map((i: Row) => <div key={i.id}>{line('item', i, `৳${i.price / 100}`, { action: 'deleteItem', id: i.id })}</div>)}
          {add('Add food or drink', 'item', c.id)}
        </section>
      ))}
      <h2 className="mt-8 text-xl font-bold">Platter / Combo meals</h2>
      {add('Add platter', 'combo')}
      {data.combos.map((p) => (
        <section key={p.id} className="mt-4 rounded border p-3">
          <div className="font-bold">{line('combo', p, `৳${p.basePrice / 100}`, { action: 'remove', entity: 'combo', id: p.id })}</div>
          {p.steps.map((s: Row) => (
            <details key={s.id}>
              <summary className="py-2">{s.name} ({s.options.length})</summary>
              <div className="pl-3">
                {line('step', s, `choose ${s.minSelect} to ${s.maxSelect}`, { action: 'remove', entity: 'step', id: s.id })}
                {s.options.map((o: Row) => <div key={o.id}>{line('option', o, `+৳${o.price / 100}`, { action: 'remove', entity: 'option', id: o.id })}</div>)}
                {add('Add option', 'option', s.id)}
              </div>
            </details>
          ))}
          {add('Add step', 'step', p.id)}
        </section>
      ))}
      </div>
      {addons && <AddonEditor key={addons.id} item={addons} onClose={() => setAddons(undefined)} />}
      {edit && (
        <div className="fixed inset-0 z-50 overflow-y-auto lg:sticky lg:top-24 lg:z-0 lg:max-h-[calc(100vh-7rem)]">
          <form onSubmit={submit} className="min-h-full space-y-3 border bg-white p-4 lg:min-h-0">
            <h2 className="text-lg font-bold">{edit.id ? 'Edit' : 'Add'} {edit.entity}</h2>
            {[...forms[edit.entity]].sort((x, y) => Number(y[2] === 'image') - Number(x[2] === 'image')).map(([k, label, type]) => type === 'bool' ? (
              <label key={k} className="flex gap-2"><input type="checkbox" checked={!!edit.values[k]} onChange={(e) => set(k, e.target.checked)} />{label}</label>
            ) : type === 'image' ? (
              <div key={k}>
                {edit.values[k] && <img src={edit.values[k]} alt="" className="mb-2 aspect-[4/3] w-full rounded-xl object-cover" />}
                <label className="block cursor-pointer rounded-xl border-2 border-dashed border-brand p-3 text-center font-bold text-brand">📷 {edit.values[k] ? 'Change photo' : 'Add photo'}{k === 'layerImageUrl' && ' (tray, transparent PNG)'}
                  <input type="file" accept="image/png,image/jpeg,image/webp" className="sr-only" disabled={busy} onChange={(e) => void upload(k, e.target.files?.[0])} />
                </label>
              </div>
            ) : (
              <label key={k} className="block text-sm">{label}
                <input className={input} value={edit.values[k]} onChange={(e) => set(k, e.target.value)}
                  type={type === 'money' || type === 'number' ? 'number' : 'text'} min={0} step={type === 'money' ? '0.01' : 1}
                  required={k.startsWith('name') || type === 'money' || type === 'number'} />
              </label>
            ))}
            <div className="flex gap-3"><button className={button} disabled={busy}>Save</button><button type="button" onClick={() => setEdit(undefined)}>Cancel</button></div>
          </form>
        </div>
      )}
      <Featured />
      <Toppings />
    </main>
  )
}
