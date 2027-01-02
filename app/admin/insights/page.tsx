'use client'
import useSWR from 'swr'
import { fetcher } from '@/lib/api-client'

export default function Insights() {
  const { data, error } = useSWR<any>('/api/admin/insights', fetcher)
  if (!data) return <p className="p-4">{error?.message ?? 'Loading…'}</p>
  return (
    <main className="mx-auto max-w-xl p-4">
      <h1>সময় ও রেটিং (৩০ দিন)</h1>
      <h2 className="font-bold">ভিড়ের সময়</h2>
      {data.hours.map(([h, n]: [string, number]) => <p key={h}>{h}:00 – {Number(h) + 1}:00 · {n} অর্ডার</p>)}
      <h2 className="mt-3 font-bold">অর্ডার থেকে Ready হতে গড় সময়</h2>
      {data.slow.map((s: any) => <p key={s.name}>{s.name}: {s.min} মিনিট ({s.n} অর্ডার)</p>)}
      <h2 className="mt-3 font-bold">রেটিং {data.count > 0 && `⭐ ${data.average.toFixed(1)} (${data.count})`}</h2>
      {data.ratings.map((r: any) => <p key={r.billId}>{'⭐'.repeat(r.stars)} {r.comment}</p>)}
    </main>
  )
}
