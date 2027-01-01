export type Lang = 'en' | 'bn'

const bnDigits = ['০', '১', '২', '৩', '৪', '৫', '৬', '৭', '৮', '৯']

export function toBnDigits(input: string | number) {
  return String(input).replace(/[0-9]/g, (d) => bnDigits[Number(d)])
}

/** Money is stored as integer poisha (1 BDT = 100 poisha). */
export function formatBDT(poisha: number, lang: Lang = 'en') {
  const taka = poisha / 100
  const hasFraction = Math.round(poisha) % 100 !== 0
  const s = taka.toLocaleString('en-IN', {
    minimumFractionDigits: hasFraction ? 2 : 0,
    maximumFractionDigits: 2,
  })
  return `৳${lang === 'bn' ? toBnDigits(s) : s}`
}

/** PDF fonts cannot render the ৳ glyph, so invoices use "BDT". */
export function formatBDTPlain(poisha: number) {
  return `BDT ${(poisha / 100).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`
}

export function num(n: number, lang: Lang) {
  return lang === 'bn' ? toBnDigits(n) : String(n)
}

/** How a paid bill was paid; a split bill stores its parts in `payments`. */
export function paymentParts(b: { payments?: unknown; paymentMethod: string | null; total: number }) {
  return (b.payments as { method: string; amount: number }[] | null) ?? [{ method: b.paymentMethod ?? 'NOT RECORDED', amount: b.total }]
}

export type Rates = { vatPercent: number; serviceChargePercent: number; serviceChargeDineInOnly: boolean }

/** Same rounding as the server's bill total, so the cashier can count change before placing. */
export function estimateTotal(subtotal: number, r: Rates, dineIn: boolean, discount = 0) {
  const service = r.serviceChargePercent > 0 && (dineIn || !r.serviceChargeDineInOnly) ? Math.round((subtotal * r.serviceChargePercent) / 100) : 0
  return Math.max(0, subtotal + service + Math.round(((subtotal + service) * r.vatPercent) / 100) - discount)
}
