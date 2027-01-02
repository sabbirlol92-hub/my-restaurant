'use client'
import { useState } from 'react'
import useSWR from 'swr'
import { PosMenu } from '@/components/pos-menu'
import { fetcher } from '@/lib/api-client'

export default function Takeaway() {
  const { data, error, mutate } = useSWR<any>('/api/staff/board', fetcher, { refreshInterval: 30000 })
  const [round, setRound] = useState(0)
  if (error && !data) return <p className="p-4">{error.message}</p>
  if (!data) return <p className="p-4">Loading…</p>
  return <PosMenu key={round} embedded tableId="" tables={[]} items={data.items} combos={data.combos} restaurant={data.restaurant} onDone={() => void mutate()} onClose={() => setRound((n) => n + 1)} />
}
