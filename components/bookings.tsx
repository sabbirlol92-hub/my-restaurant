'use client'
import useSWR from 'swr'
import { api, fetcher } from '@/lib/api-client'

export function Bookings() {
  const { data, mutate } = useSWR<any[]>('/api/staff/bookings', fetcher, { refreshInterval: 30000 })
  const send = (body: object) => api('/api/staff/bookings', { body }).then(() => mutate()).then(() => true).catch((e: Error) => { alert(e.message); return false })
  return (
    <section className="my-3 rounded-xl border p-3">
      <b>📅 টেবিল বুকিং ({data?.length ?? 0})</b>
      {data?.map((x) => <div key={x.id} className="flex justify-between py-1 text-sm"><span>{new Date(x.at).toLocaleString('en-GB', { timeZone: 'Asia/Dhaka', dateStyle: 'short', timeStyle: 'short' })} · T{x.tableNumber} · {x.name} ({x.guests}) · <a href={`tel:${x.phone}`}>{x.phone}</a></span><button aria-label="Cancel booking" onClick={() => { if (confirm(`Cancel booking for ${x.name}?`)) void send({ deleteId: x.id }) }}>✕</button></div>)}
      <details>
        <summary className="text-sm font-bold">+ নতুন বুকিং</summary>
        <form className="mt-2 flex flex-col gap-2" onSubmit={async (e) => {
          e.preventDefault(); const f = e.currentTarget; const v = new FormData(f)
          if (await send({ name: v.get('name'), phone: v.get('phone'), tableNumber: Number(v.get('table')), guests: Number(v.get('guests')), at: new Date(`${v.get('at')}+06:00`).toISOString() })) f.reset()
        }}>
          <input name="name" required placeholder="নাম" />
          <input name="phone" required inputMode="tel" placeholder="ফোন" />
          <input name="table" type="number" min="1" required placeholder="টেবিল নম্বর" />
          <input name="guests" type="number" min="1" required placeholder="কয়জন" />
          <input name="at" type="datetime-local" required aria-label="Date and time" />
          <button className="rounded-lg border p-2 font-bold">Save</button>
        </form>
      </details>
    </section>
  )
}
