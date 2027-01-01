'use client'
import useSWR from 'swr'
import { fetcher } from '@/lib/api-client'

export default function Tokens() {
  const { data, error } = useSWR<{ cooking: number[]; ready: number[] }>('/api/token', fetcher, { refreshInterval: 5000 })
  return (
    <main className="min-h-screen bg-white p-6 text-center">
      {error && <p role="alert" className="text-red-700">Connection lost. Retrying…</p>}
      <div className="grid gap-6 sm:grid-cols-2">
        {([['রান্না হচ্ছে / Preparing', data?.cooking, 'text-amber-700'], ['রেডি / Ready', data?.ready, 'text-green-700']] as const).map(([title, list, color]) => (
          <section key={title}>
            <h1 className="text-3xl font-bold">{title}</h1>
            <div className={`mt-6 flex flex-wrap justify-center gap-6 text-6xl font-extrabold ${color}`}>{list?.map((n, i) => <span key={i}>{n}</span>)}</div>
          </section>
        ))}
      </div>
    </main>
  )
}
