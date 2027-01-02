'use client'
import { useState } from 'react'
import useSWR from 'swr'
import { PosMenu } from '@/components/pos-menu'
import { fetcher } from '@/lib/api-client'

export default function Waiter() {
  const { data, error, mutate } = useSWR<any>('/api/staff/waiter', fetcher, { refreshInterval: 30000 })
  const [round, setRound] = useState(0)
  if (!data) return <p className="p-4">{error?.message ?? 'Loading…'}</p>
  return <PosMenu key={round} waiter embedded tableId="" tables={data.tables} items={data.items} combos={data.combos} restaurant={data.restaurant} onDone={() => void mutate()} onClose={() => setRound((n) => n + 1)} />
}
