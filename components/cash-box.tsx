'use client'
import { formatBDT } from '@/lib/money'

/** Cash taken from the customer and the change to give back. Amounts are in poisha. */
export function CashBox({ total, given, onGiven }: { total: number; given: string; onGiven: (v: string) => void }) {
  const change = Math.round(Number(given) * 100) - total
  return (
    <div className="flex flex-col gap-2">
      <b>Total {formatBDT(total)}</b>
      <div className="flex flex-wrap gap-2"><button type="button" className="flex-1 rounded-lg border p-2 font-bold" onClick={() => onGiven(String(total / 100))}>Exact</button>{[100, 200, 500, 1000].map((n) => <button key={n} type="button" className="flex-1 rounded-lg border p-2 font-bold" onClick={() => onGiven(String(n))}>৳{n}</button>)}</div>
      <input type="number" inputMode="decimal" min="0" placeholder="Cash received (৳)" aria-label="Cash received" value={given} onChange={(e) => onGiven(e.target.value)} className="w-full rounded-lg border p-2" />
      {given !== '' && <p className="text-lg font-bold" style={{ color: change < 0 ? '#b91c1c' : '#15803d' }}>{change < 0 ? `Short ${formatBDT(-change)}` : `Change to return ${formatBDT(change)}`}</p>}
    </div>
  )
}
