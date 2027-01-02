import { backup } from '@/lib/backup'
import { HttpError, json, route } from '@/lib/http'
import { formatBDT } from '@/lib/money'
import { profit } from '@/lib/profit'

export const dynamic = 'force-dynamic'

export const GET = route(async (req) => {
  const { CRON_SECRET, TELEGRAM_BOT_TOKEN, TELEGRAM_CHAT_ID } = process.env
  if (!CRON_SECRET || req.headers.get('authorization') !== `Bearer ${CRON_SECRET}`) throw new HttpError(401, 'Not allowed')
  if (!TELEGRAM_BOT_TOKEN || !TELEGRAM_CHAT_ID) throw new HttpError(500, 'Telegram is not set up')
  // Runs just after midnight in Dhaka, so step back 2 hours to get the day that ended.
  const day = new Date(Date.now() + 4 * 3600_000).toISOString().slice(0, 10)
  const start = new Date(`${day}T00:00:00+06:00`)
  const r = await profit(start, new Date(start.getTime() + 24 * 3600_000))
  const text = `📊 ${day}\nবিল: ${r.bills}\nবিক্রি: ${formatBDT(r.sales)}\nVAT: ${formatBDT(r.vat)}\nখরচ: ${formatBDT(r.cost)}\nলাভ: ${formatBDT(r.profit)}`
  const res = await fetch(`https://api.telegram.org/bot${TELEGRAM_BOT_TOKEN}/sendMessage`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ chat_id: TELEGRAM_CHAT_ID, text }) })
  if (!res.ok) throw new HttpError(502, 'Telegram did not accept the report')
  // Weekly backup file, sent with Friday's report.
  if (new Date(`${day}T12:00:00Z`).getUTCDay() === 5) {
    const form = new FormData()
    form.set('chat_id', TELEGRAM_CHAT_ID)
    form.set('document', new Blob([await backup()], { type: 'application/json' }), `backup-${day}.json`)
    const sent = await fetch(`https://api.telegram.org/bot${TELEGRAM_BOT_TOKEN}/sendDocument`, { method: 'POST', body: form })
    if (!sent.ok) throw new HttpError(502, 'Telegram did not accept the backup')
  }
  return json({ ok: true })
})
