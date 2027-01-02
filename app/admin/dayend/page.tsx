'use client'
import { useState } from 'react'
import useSWR from 'swr'
import { fetcher } from '@/lib/api-client'
import { formatBDT } from '@/lib/money'

export default function DayEnd() {
  const [date, setDate] = useState(() => new Date(Date.now() + 6 * 3600_000).toISOString().slice(0, 10))
  const { data, error } = useSWR<any>(`/api/admin/dayend?date=${date}`, fetcher)
  const row = (k: string, v: number) => <div key={k} className="flex justify-between py-0.5"><span>{k}</span><b>{formatBDT(v)}</b></div>
  return (
    <main className="mx-auto max-w-sm p-4">
      <h1>দিন শেষের রিপোর্ট</h1>
      <input type="date" aria-label="Date" value={date} onChange={(e) => e.target.value && setDate(e.target.value)} />
      {error && <p role="alert">{error.message}</p>}
      {data && <>
        <p className="my-2 font-bold">{data.day} · {data.count} bills</p>
        {row('বিক্রি', data.sales)}
        {Object.entries(data.methods).map(([k, v]) => row(k, v as number))}
        <hr />
        {row('খরচ', data.cost)}{row('Refund', data.refund)}{row('Discount', data.discount)}{row('ক্যাশ কম (−) / বেশি', data.drawer)}
        <hr />
        <b>কে কত টাকা নিয়েছে</b>
        {Object.entries(data.people).map(([k, v]) => row(k, v as number))}
        <button className="no-print mt-3 w-full rounded-lg bg-brand p-3 font-bold text-brand-foreground" onClick={() => window.print()}>Print</button>
      </>}
    </main>
  )
}
