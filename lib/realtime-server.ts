import 'server-only'

/**
 * Sends Supabase Realtime Broadcast messages over REST. Payloads are only
 * "something changed" hints — never order or customer data — because broadcast
 * channels are readable by anyone who knows the topic. Clients refetch through
 * authorized API routes when they receive a hint.
 */
export async function broadcast(messages: { topic: string; event: string; payload?: Record<string, unknown> }[]) {
  const url = process.env.SUPABASE_URL ?? process.env.NEXT_PUBLIC_SUPABASE_URL
  const key = process.env.SUPABASE_SECRET_KEY ?? process.env.SUPABASE_SERVICE_ROLE_KEY
  if (!url || !key) return
  try {
    await fetch(`${url}/realtime/v1/api/broadcast`, {
      method: 'POST',
      headers: { apikey: key, ...(key.startsWith('sb_') ? {} : { Authorization: `Bearer ${key}` }), 'Content-Type': 'application/json' },
      body: JSON.stringify({
        messages: messages.map((m) => ({ topic: m.topic, event: m.event, payload: m.payload ?? {}, private: false })),
      }),
      signal: AbortSignal.timeout(3000),
    })
  } catch (e) {
    console.error('[realtime] broadcast failed', e)
  }
}

export const OPS_TOPIC = 'rq-ops'
export const billTopic = (billId: string) => `rq-bill-${billId}`

export function notifyOps(event: 'orders' | 'alerts' | 'chat' | 'tables' | 'bills', extra?: { billId?: string; sound?: boolean }) {
  const msgs: { topic: string; event: string; payload: { sound: boolean } }[] = [{ topic: OPS_TOPIC, event, payload: { sound: extra?.sound ?? false } }]
  if (extra?.billId) msgs.push({ topic: billTopic(extra.billId), event: 'update', payload: { sound: false } })
  return broadcast(msgs)
}
