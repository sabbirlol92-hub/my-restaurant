import { headers } from 'next/headers'
import { redirect } from 'next/navigation'
import QRCode from 'qrcode'
import { AddTable, TableActions } from './controls'
import { signTable } from '@/lib/crypto'
import { prisma } from '@/lib/db'
import { requireStaff } from '@/lib/staff-auth'

export const dynamic = 'force-dynamic'

export default async function Tables() {
  try { await requireStaff('tables.manage') } catch { redirect('/admin/login') }
  const h = await headers()
  const origin = `https://${h.get('host')}`
  const tables = await prisma.diningTable.findMany({ where: { active: true }, orderBy: { number: 'asc' } })
  const cards = await Promise.all(tables.map(async (t) => {
    const url = `${origin}/order?table=${t.id}&token=${signTable(t.id, t.tokenVersion)}`
    return { ...t, url, qr: await QRCode.toDataURL(url, { width: 480, margin: 2 }) }
  }))
  return (
    <main className="mx-auto max-w-3xl p-4">
      <h1 className="mb-4 text-2xl font-bold">Table QR codes</h1>
      <AddTable next={Math.max(0, ...tables.map((t) => t.number)) + 1} />
      <div className="grid gap-4 sm:grid-cols-2">
        {cards.map((c) => (
          <div key={c.id} className="rounded-lg border p-4 text-center">
            <h2 className="font-bold">Table {c.number}</h2>
            <img src={c.qr} alt={`QR for table ${c.number}`} className="mx-auto w-48" />
            <a className="underline" href={c.url}>Open order page</a>
            <a className="no-print ml-3 underline" href={c.qr} download={`table-${c.number}-qr.png`}>Download QR</a>
            <TableActions id={c.id} number={c.number} />
          </div>
        ))}
      </div>
    </main>
  )
}
