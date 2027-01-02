'use client'
import { useState } from 'react'
import { api } from '@/lib/api-client'

export function Cleanup({ onDone }: { onDone: () => void }) {
  const [before, setBefore] = useState('')
  const [count, setCount] = useState<number>()
  const [word, setWord] = useState('')
  const [msg, setMsg] = useState('')
  const [busy, setBusy] = useState(false)
  async function run(confirm?: string) {
    setBusy(true); setMsg('')
    try {
      const r = await api<{ count: number; deleted: boolean }>('/api/admin/cleanup', { body: { before, ...(confirm ? { confirm } : {}) } })
      if (r.deleted) { setCount(undefined); setWord(''); setMsg(`${r.count} old bills deleted.`); onDone() } else setCount(r.count)
    } catch (e) { setMsg((e as Error).message) }
    setBusy(false)
  }
  return (
    <section className="mt-6 flex flex-col gap-2 rounded-xl border p-3">
      <h2 className="font-bold">Delete old orders</h2>
      <p className="text-sm">Paid, refunded and void bills before this date are deleted for good, including from reports and history. Save your reports or a backup first.</p>
      <input type="date" aria-label="Delete orders before" value={before} onChange={(e) => { setBefore(e.target.value); setCount(undefined) }} />
      <button type="button" disabled={!before || busy} className="rounded border p-2 font-bold" onClick={() => void run()}>Check how many</button>
      {count !== undefined && <>
        <p>{count} bills will be deleted. Type DELETE to confirm.</p>
        <input aria-label="Type DELETE" value={word} onChange={(e) => setWord(e.target.value)} placeholder="DELETE" />
        <button type="button" disabled={word !== 'DELETE' || !count || busy} className="rounded bg-red-700 p-2 font-bold text-white disabled:opacity-40" onClick={() => void run(word)}>Delete permanently</button>
      </>}
      <p role="status" className="text-sm">{msg}</p>
    </section>
  )
}
