'use client'
import useSWR from 'swr'
import { api, fetcher } from '@/lib/api-client'

const box = 'mb-3 flex flex-col gap-2 rounded-lg border p-3'
const btn = 'rounded-lg bg-brand p-3 font-bold text-brand-foreground'
const shopFields = [['restaurantName', 'Restaurant name'], ['restaurantNameBn', 'নাম (বাংলা)'], ['address', 'Address'], ['phone', 'Phone'], ['binNumber', 'BIN'], ['vatPercent', 'VAT %'], ['serviceChargePercent', 'Service charge %']]

export default function ShopSettings() {
  const { data, error, mutate } = useSWR<any>('/api/admin/settings', fetcher, { revalidateOnFocus: false })
  const send = (body: object) => api('/api/admin/settings', { body }).then(() => mutate()).then(() => alert('Saved')).catch((e: Error) => alert(e.message))
  if (error) return <p className="p-4">{error.message}</p>
  if (!data) return <p className="p-4">Loading…</p>
  const read = (f: HTMLFormElement) => Object.fromEntries(new FormData(f)) as Record<string, string>
  return (
    <main className="mx-auto max-w-xl p-4">
      <h1>Settings</h1>
      <form className={box} onSubmit={(e) => {
        e.preventDefault(); const v = read(e.currentTarget)
        void send({ shop: { ...v, vatPercent: Number(v.vatPercent), serviceChargePercent: Number(v.serviceChargePercent), serviceChargeDineInOnly: v.serviceChargeDineInOnly === 'on' } })
      }}>
        {shopFields.map(([k, label]) => <label key={k} className="text-sm">{label}<input name={k} defaultValue={data.settings[k]} type={k.endsWith('Percent') ? 'number' : 'text'} step="0.01" min="0" className="w-full" /></label>)}
        <label className="text-sm"><input type="checkbox" name="serviceChargeDineInOnly" defaultChecked={data.settings.serviceChargeDineInOnly} /> Service charge for dine-in only</label>
        <button className={btn}>Save</button>
      </form>
      <h2 className="mb-2 font-bold">Delivery areas</h2>
      {[...data.zones, null].map((z: any) => (
        <form key={z?.id ?? `new${data.zones.length}`} className={box} onSubmit={(e) => {
          e.preventDefault(); const v = read(e.currentTarget)
          void send({ id: z?.id, zone: { name: v.name, nameBn: v.nameBn || v.name, fee: Math.round(Number(v.fee) * 100), freeAbove: v.freeAbove ? Math.round(Number(v.freeAbove) * 100) : null, etaMinutes: Number(v.eta), active: v.active === 'on' } })
        }}>
          <b>{z ? z.name : '+ New area'}</b>
          <input name="name" required placeholder="Area name" aria-label="Area name" defaultValue={z?.name} />
          <input name="nameBn" placeholder="নাম (বাংলা)" aria-label="Bangla name" defaultValue={z?.nameBn} />
          <label className="text-sm">Fee ৳<input name="fee" type="number" min="0" step="0.01" required defaultValue={z ? z.fee / 100 : ''} className="w-full" /></label>
          <label className="text-sm">Free above ৳ (optional)<input name="freeAbove" type="number" min="0" step="0.01" defaultValue={z?.freeAbove != null ? z.freeAbove / 100 : ''} className="w-full" /></label>
          <label className="text-sm">Minutes<input name="eta" type="number" min="5" max="300" required defaultValue={z?.etaMinutes ?? 45} className="w-full" /></label>
          <label className="text-sm"><input type="checkbox" name="active" defaultChecked={z?.active ?? true} /> Active</label>
          <button className={btn}>Save area</button>
        </form>
      ))}
    </main>
  )
}
