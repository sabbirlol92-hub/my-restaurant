'use client'
import { useEffect, useState } from 'react'
import { api } from '@/lib/api-client'
import { formatBDT } from '@/lib/money'

type Queued = { body: { key: string }; where: string; total: number; error?: string }
const read = (): Queued[] => { try { return JSON.parse(localStorage.getItem('pos-queue') ?? '[]') } catch { return [] } }
const write = (q: Queued[]) => { localStorage.setItem('pos-queue', JSON.stringify(q)); window.dispatchEvent(new Event('pos-queue')) }
export const queueOrder = (o: Queued) => write([...read(), o])

let sending = false
async function flush() {
  if (sending) return
  sending = true
  for (const o of read()) {
    try {
      await api('/api/staff/board', { body: o.body })
      write(read().filter((x) => x.body.key !== o.body.key))
    } catch (e) {
      if (e instanceof TypeError) break
      write(read().map((x) => (x.body.key === o.body.key ? { ...x, error: (e as Error).message } : x)))
    }
  }
  sending = false
}

/** Sends orders taken without internet, and shows the ones still waiting. */
export function OfflineSync() {
  const [queue, setQueue] = useState<Queued[]>([])
  useEffect(() => {
    const show = () => setQueue(read())
    window.addEventListener('pos-queue', show)
    window.addEventListener('online', flush)
    show(); void flush()
    const timer = setInterval(flush, 15000)
    return () => { clearInterval(timer); window.removeEventListener('pos-queue', show); window.removeEventListener('online', flush) }
  }, [])
  if (!queue.length) return null
  return (
    <div role="status" className="border-b bg-amber-100 p-2 text-sm text-black">
      <b>{queue.length} order(s) waiting to sync</b>
      {queue.map((o) => <div key={o.body.key}>{o.where} · {formatBDT(o.total)}{o.error && <> · {o.error} <button className="underline" onClick={() => { if (confirm('Delete this unsent order?')) write(read().filter((x) => x.body.key !== o.body.key)) }}>Delete</button></>}</div>)}
    </div>
  )
}
