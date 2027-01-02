'use client'
import { useState } from 'react'
import { api } from '@/lib/api-client'

export function Rate({ billId }: { billId: string }) {
  const [stars, setStars] = useState(0)
  const [msg, setMsg] = useState('')
  return (
    <form className="my-3 rounded-xl border bg-card p-3 text-center" onSubmit={async (e) => {
      e.preventDefault()
      try { await api(`/api/bills/${billId}/rate`, { body: { stars, comment: new FormData(e.currentTarget).get('comment') } }); setMsg('ধন্যবাদ!') } catch (x) { setMsg((x as Error).message) }
    }}>
      <b>খাবার কেমন লাগল?</b>
      <div className="text-3xl">{[1, 2, 3, 4, 5].map((n) => <button key={n} type="button" aria-label={`${n} star`} aria-pressed={n <= stars} onClick={() => setStars(n)}>{n <= stars ? '★' : '☆'}</button>)}</div>
      <input name="comment" maxLength={300} placeholder="মন্তব্য (ইচ্ছা হলে)" className="my-2 w-full rounded border p-2" />
      <button disabled={!stars} className="rounded bg-brand px-4 py-2 text-brand-foreground disabled:opacity-50">পাঠান</button>
      <p role="status">{msg}</p>
    </form>
  )
}
