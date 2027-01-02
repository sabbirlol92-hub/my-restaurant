'use client'
import { useState } from 'react'
import useSWR from 'swr'
import { api, fetcher } from '@/lib/api-client'

export function SoldOut() {
  const [open, setOpen] = useState(false)
  const { data, mutate } = useSWR<{ id: string; name: string; inStock: boolean }[]>(open ? '/api/staff/soldout' : null, fetcher)
  return (
    <div className="my-3">
      <button className="rounded-lg border px-3 py-2 font-bold" onClick={() => setOpen(!open)}>🚫 Sold out</button>
      {open && <div className="mt-2 flex flex-wrap gap-2">{data?.map((i) => <button key={i.id} className={`rounded-full px-3 py-1 text-sm font-bold ${i.inStock ? 'bg-green-100 text-green-800' : 'bg-red-100 text-red-800'}`} onClick={() => api('/api/staff/soldout', { body: { id: i.id, inStock: !i.inStock } }).then(() => mutate()).catch((e) => alert(e.message))}>{i.name}{!i.inStock && ' (শেষ)'}</button>)}</div>}
    </div>
  )
}
