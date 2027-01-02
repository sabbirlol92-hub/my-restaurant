import { formatBDT } from '@/lib/money'

type Bill = { billNumber: number; tableNumber: number | null; customerName: string | null; subtotal: number; vat: number; serviceCharge: number; deliveryFee: number; total: number; discount?: number
  orders: { items: { name: string; qty: number; unitPrice: number; lineTotal: number; modifiers?: unknown }[] }[] }
type Restaurant = { restaurantName: string; address: string; phone: string; binNumber: string } | null

const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!)

/** Opens an 80mm-style receipt and the browser's print dialog. */
export function printReceipt(bill: Bill, r: Restaurant, paidWith?: string) {
  const w = window.open('', '', 'width=360,height=640')
  if (!w) return alert('Please allow pop-ups to print')
  const row = (a: string, b: number) => `<tr><td>${esc(a)}</td><td align="right">${formatBDT(b)}</td></tr>`
  w.document.write(`<!doctype html><meta charset="utf-8"><title>Bill ${bill.billNumber}</title>
<body style="font:12px monospace;width:72mm;margin:auto"><div style="text-align:center"><b style="font-size:15px">${esc(r?.restaurantName ?? '')}</b><br>${esc(r?.address ?? '')}<br>${esc(r?.phone ?? '')}${r?.binNumber ? `<br>BIN ${esc(r.binNumber)}` : ''}</div><hr>
Bill #${bill.billNumber} · ${bill.tableNumber ? `Table ${bill.tableNumber}` : esc(bill.customerName ?? '')}<br>${new Date().toLocaleString()}<hr>
<table width="100%">${bill.orders.flatMap((o) => o.items).map((i) => row(`${i.qty} x ${[i.name, ...((i.modifiers ?? []) as { name: string }[]).map((m) => m.name)].join(', ')}`, i.lineTotal)).join('')}</table><hr>
<table width="100%">${row('Subtotal', bill.subtotal)}${bill.serviceCharge ? row('Service', bill.serviceCharge) : ''}${bill.vat ? row('VAT', bill.vat) : ''}${bill.deliveryFee ? row('Delivery', bill.deliveryFee) : ''}${bill.discount ? row('Discount', -bill.discount) : ''}<tr><td><b>TOTAL</b></td><td align="right"><b>${formatBDT(bill.total)}</b></td></tr></table><hr>
<div style="text-align:center">${paidWith ? `PAID (${esc(paidWith)})<br>` : ''}Thank you. Visit again!</div>`)
  w.document.close()
  w.focus()
  w.print()
}
