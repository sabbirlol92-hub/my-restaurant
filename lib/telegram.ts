import 'server-only'

/** Best effort: a Telegram problem must never block the till. */
export async function notifyOwner(text: string) {
  const { TELEGRAM_BOT_TOKEN: token, TELEGRAM_CHAT_ID: chat_id } = process.env
  if (!token || !chat_id) return
  await fetch(`https://api.telegram.org/bot${token}/sendMessage`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ chat_id, text }), signal: AbortSignal.timeout(3000) }).catch(() => {})
}
