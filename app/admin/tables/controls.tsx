'use client'
import { useRouter } from 'next/navigation'
import { api } from '@/lib/api-client'

function useSend() {
  const router = useRouter()
  return (body: object) => api('/api/admin/tables', { body }).then(() => { router.refresh(); return true }).catch((e: Error) => { alert(e.message); return false })
}

export function AddTable({ next }: { next: number }) {
  const send = useSend()
  return (
    <form className="no-print mb-4 flex flex-wrap items-end gap-2 rounded-lg border p-4" onSubmit={(e) => {
      e.preventDefault()
      const f = new FormData(e.currentTarget)
      void send({ action: 'add', number: Number(f.get('number')), zone: String(f.get('zone')), capacity: Number(f.get('capacity')) })
    }}>
      <label>Table no.<br /><input key={next} name="number" type="number" min={1} max={999} defaultValue={next} required className="w-24" /></label>
      <label>Area<br /><input name="zone" defaultValue="Main Hall" required maxLength={40} /></label>
      <label>Seats<br /><input name="capacity" type="number" min={1} max={50} defaultValue={4} required className="w-20" /></label>
      <button className="rounded-lg bg-brand px-4 py-2 text-brand-foreground">+ Add table</button>
    </form>
  )
}

export function TableActions({ id, number }: { id: string; number: number }) {
  const send = useSend()
  return (
    <div className="no-print mt-2 flex justify-center gap-2 text-sm">
      <button className="rounded border px-3 py-1" onClick={() => { if (confirm(`New QR for table ${number}? The printed QR will stop working.`)) void send({ action: 'rotate', id }) }}>New QR</button>
      <button className="rounded border px-3 py-1 text-red-700" onClick={() => { if (confirm(`Remove table ${number}?`)) void send({ action: 'remove', id }) }}>Remove</button>
    </div>
  )
}
