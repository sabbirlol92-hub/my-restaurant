'use client'
import { useEffect, useState } from 'react'
import { api } from '@/lib/api-client'

const colours = ['#9e3b20', '#c81e1e', '#0f6b5c', '#1f5a3d', '#2d4a9e', '#6d2e77', '#b45309', '#111827']
const presets = [['warm', 'Warm'], ['light', 'Light'], ['dark', 'Dark']] as const

export default function ThemePage() {
  const [preset, setPreset] = useState<'warm' | 'light' | 'dark'>('warm')
  const [primary, setPrimary] = useState('#9e3b20')
  const [msg, setMsg] = useState('')
  useEffect(() => {
    api<{ preset: 'warm' | 'light' | 'dark'; primary: string }>('/api/admin/theme').then((t) => { setPreset(t.preset); setPrimary(t.primary) }).catch((e) => setMsg(e.message))
  }, [])
  return (
    <main className="mx-auto flex max-w-xl flex-col gap-3 p-4">
      <h1 className="text-2xl font-bold">Theme &amp; Colour</h1>
      <div className="flex flex-wrap gap-2">{colours.map((c) => <button type="button" key={c} aria-label={c} onClick={() => setPrimary(c)} className="size-11 rounded-full border-4" style={{ background: c, borderColor: c === primary ? '#f5b301' : '#fff' }} />)}</div>
      <label className="flex items-center gap-2">Custom colour <input type="color" value={primary} onChange={(e) => setPrimary(e.target.value)} className="h-11 w-16" /></label>
      <div className="flex gap-2">{presets.map(([id, label]) => <button type="button" key={id} aria-pressed={preset === id} onClick={() => setPreset(id)} className="flex-1 rounded-xl border p-2 font-bold">{label}</button>)}</div>
      <div className="rounded-xl p-6 text-center font-bold text-white" style={{ background: primary }}>Preview</div>
      <button type="button" className="rounded-xl border p-3 font-bold" onClick={() => api('/api/admin/theme', { body: { preset, primary } }).then(() => setMsg('Saved')).catch((e) => setMsg(e.message))}>Save</button>
      <p role="status">{msg}</p>
    </main>
  )
}
