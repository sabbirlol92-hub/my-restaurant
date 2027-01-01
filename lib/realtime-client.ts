'use client'

import { createClient, type SupabaseClient } from '@supabase/supabase-js'
import { useEffect, useEffectEvent, useRef, useState } from 'react'

let client: SupabaseClient | null = null
function sb() {
  if (!client) {
    client = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, (process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ?? process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY)!, {
      auth: { persistSession: false, autoRefreshToken: false },
    })
  }
  return client
}

/** Subscribes to Supabase Realtime broadcast topics. Payloads are change hints only. */
export function useRealtime(topics: string[], onEvent: (event: string, payload: { sound?: boolean }) => void) {
  const handle = useEffectEvent(onEvent)
  const key = topics.join('|')
  useEffect(() => {
    if (!key) return
    const channels = key.split('|').map((topic) =>
      sb()
        .channel(topic)
        .on('broadcast', { event: '*' }, (msg) => handle(msg.event, (msg.payload ?? {}) as { sound?: boolean }))
        .subscribe(),
    )
    return () => {
      for (const c of channels) sb().removeChannel(c)
    }
  }, [key])
}

/** WebAudio chime so alerts need no audio asset. Browsers require one user gesture to enable. */
export function useChime() {
  const ctxRef = useRef<AudioContext | null>(null)
  const [enabled, setEnabled] = useState(false)
  const enable = () => {
    ctxRef.current ??= new AudioContext()
    void ctxRef.current.resume()
    setEnabled(true)
  }
  const play = () => {
    const ctx = ctxRef.current
    if (!ctx || !enabled) return
    const now = ctx.currentTime
    ;[880, 1320].forEach((freq, i) => {
      const osc = ctx.createOscillator()
      const gain = ctx.createGain()
      osc.frequency.value = freq
      osc.type = 'sine'
      gain.gain.setValueAtTime(0.0001, now + i * 0.18)
      gain.gain.exponentialRampToValueAtTime(0.3, now + i * 0.18 + 0.02)
      gain.gain.exponentialRampToValueAtTime(0.0001, now + i * 0.18 + 0.35)
      osc.connect(gain).connect(ctx.destination)
      osc.start(now + i * 0.18)
      osc.stop(now + i * 0.18 + 0.4)
    })
  }
  return { enabled, enable, disable: () => setEnabled(false), play }
}

export function useNow(intervalMs = 1000) {
  const [now, setNow] = useState(() => Date.now())
  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), intervalMs)
    return () => clearInterval(id)
  }, [intervalMs])
  return now
}

export function elapsed(from: string | Date, now: number) {
  const s = Math.max(0, Math.floor((now - new Date(from).getTime()) / 1000))
  const m = Math.floor(s / 60)
  return m >= 60 ? `${Math.floor(m / 60)}h ${m % 60}m` : `${m}:${String(s % 60).padStart(2, '0')}`
}
