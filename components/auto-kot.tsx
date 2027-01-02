'use client'
import { useEffect, useState } from 'react'
import useSWR from 'swr'
import { fetcher } from '@/lib/api-client'
import { printKot } from '@/lib/print-kot'

/** Prints a ticket for each new QR order while this page is open on this device. */
export function AutoKot() {
  const [on, setOn] = useState(false)
  const { data } = useSWR<any>(on ? '/api/staff/board' : null, fetcher, { refreshInterval: 5000, refreshWhenHidden: true })
  useEffect(() => { setOn(localStorage.getItem('auto-kot') !== null) }, [])
  useEffect(() => {
    if (!on || !data) return
    const since = Number(localStorage.getItem('auto-kot'))
    const done: string[] = JSON.parse(localStorage.getItem('auto-kot-done') ?? '[]')
    const fresh = data.orders.filter((o: any) => o.mode === 'DINE_IN' && !o.createdBy && ['ACCEPTED', 'PREPARING'].includes(o.status) && Date.parse(o.createdAt) > since && !done.includes(o.id))
    // One at a time; the next refresh prints the next one.
    const o = fresh[fresh.length - 1]
    if (!o) return
    localStorage.setItem('auto-kot-done', JSON.stringify([...done, o.id].slice(-300)))
    printKot(`Table ${o.tableNumber} · #${o.orderNumber}`, o.items.map((i: any) => ({ qty: i.qty, label: [i.name, ...(i.modifiers ?? []).map((m: any) => m.name), i.notes].filter(Boolean).join(', ') })), o.note ?? '')
  }, [on, data])
  return <label className="mb-2 block text-sm"><input type="checkbox" checked={on} onChange={(e) => {
    if (e.target.checked) localStorage.setItem('auto-kot', String(Date.now())); else localStorage.removeItem('auto-kot')
    setOn(e.target.checked)
  }} /> QR অর্ডারের KOT অটো প্রিন্ট</label>
}
