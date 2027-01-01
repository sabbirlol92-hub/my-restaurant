import 'server-only'
import { PDFDocument, StandardFonts, degrees, rgb } from 'pdf-lib'
import { formatBDTPlain } from '@/lib/money'
import type { loadBillView } from '@/lib/bill-access'
import type { getSettings } from '@/lib/settings'

type BillView = Awaited<ReturnType<typeof loadBillView>>
type Settings = Awaited<ReturnType<typeof getSettings>>

const GREEN = rgb(0.12, 0.35, 0.24)
const GRAY = rgb(0.35, 0.38, 0.36)
const DARK = rgb(0.08, 0.12, 0.1)

/** Standard PDF fonts are WinAnsi only, so strip anything outside Latin-1. */
const ascii = (s: string) => s.replace(/[^\x20-\x7E\xA0-\xFF]/g, '').trim()

export function dhakaTime(d: Date) {
  return new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Asia/Dhaka', day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit', hour12: true,
  }).format(d)
}

export async function renderInvoicePdf(bill: BillView, settings: Settings) {
  const pdf = await PDFDocument.create()
  pdf.setTitle(`Invoice INV-${bill.billNumber}`)
  const page = pdf.addPage([595, 842])
  const font = await pdf.embedFont(StandardFonts.Helvetica)
  const bold = await pdf.embedFont(StandardFonts.HelveticaBold)
  const { width } = page.getSize()
  const M = 48
  let y = 790

  const text = (s: string, x: number, size = 10, f = font, color = DARK) => page.drawText(ascii(s), { x, y, size, font: f, color })
  const right = (s: string, xRight: number, size = 10, f = font, color = DARK) => {
    const t = ascii(s)
    page.drawText(t, { x: xRight - f.widthOfTextAtSize(t, size), y, size, font: f, color })
  }

  page.drawRectangle({ x: 0, y: 812, width, height: 30, color: GREEN })
  text(settings.restaurantName, M, 22, bold, GREEN)
  right('TAX INVOICE', width - M, 14, bold, GREEN)
  y -= 18
  text(settings.address, M, 9, font, GRAY)
  right(`INV-${String(bill.billNumber).padStart(6, '0')}`, width - M, 10, bold)
  y -= 13
  text(`Phone ${settings.phone}${settings.binNumber ? `   |   BIN ${settings.binNumber}` : ''}`, M, 9, font, GRAY)
  right(dhakaTime(bill.paidAt ?? bill.updatedAt), width - M, 9, font, GRAY)

  y -= 30
  page.drawLine({ start: { x: M, y: y + 12 }, end: { x: width - M, y: y + 12 }, thickness: 0.6, color: GRAY })
  const modeLine =
    bill.mode === 'DINE_IN' ? `Dine-in  |  Table ${bill.tableNumber}` : bill.mode === 'DELIVERY' ? 'Home Delivery' : 'Pickup'
  text('Order mode', M, 8, font, GRAY)
  text('Orders', 300, 8, font, GRAY)
  y -= 13
  text(modeLine, M, 11, bold)
  text(bill.orders.map((o) => `#${o.orderNumber}`).join(', '), 300, 11, bold)
  if (bill.customerName || bill.customerPhone) {
    y -= 15
    text(`${bill.customerName ?? ''}  ${bill.customerPhone ?? ''}`, M, 10)
  }
  if (bill.mode === 'DELIVERY' && bill.address) {
    y -= 13
    text(`${bill.address}${bill.zone ? ` (${bill.zone.name})` : ''}`.slice(0, 95), M, 9, font, GRAY)
  }

  y -= 30
  page.drawRectangle({ x: M, y: y - 6, width: width - 2 * M, height: 20, color: rgb(0.93, 0.95, 0.93) })
  text('Item', M + 8, 9, bold)
  right('Qty', 360, 9, bold)
  right('Unit', 450, 9, bold)
  right('Amount', width - M - 8, 9, bold)
  y -= 22

  for (const order of bill.orders) {
    if (order.status === 'REJECTED' || order.status === 'CANCELLED') continue
    for (const item of order.items) {
      if (y < 200) break
      text(item.name, M + 8, 10, bold)
      right(String(item.qty), 360, 10)
      right(formatBDTPlain(item.unitPrice), 450, 10)
      right(formatBDTPlain(item.lineTotal), width - M - 8, 10)
      const mods = (item.modifiers as { name: string }[]).map((m) => m.name).join(', ')
      if (mods) {
        y -= 12
        text(mods.slice(0, 90), M + 16, 8, font, GRAY)
      }
      if (item.notes) {
        y -= 12
        text(`Note: ${item.notes}`.slice(0, 90), M + 16, 8, font, GRAY)
      }
      y -= 18
    }
  }

  y -= 4
  page.drawLine({ start: { x: 320, y: y + 10 }, end: { x: width - M, y: y + 10 }, thickness: 0.6, color: GRAY })
  const rows: [string, number][] = [['Subtotal', bill.subtotal]]
  if (bill.serviceCharge) rows.push([`Service charge (${settings.serviceChargePercent}%)`, bill.serviceCharge])
  if (bill.vat) rows.push([`VAT (${settings.vatPercent}%)`, bill.vat])
  if (bill.discount) rows.push(['Discount', -bill.discount])
  if (bill.mode === 'DELIVERY') rows.push(['Delivery fee', bill.deliveryFee])
  for (const [label, v] of rows) {
    y -= 4
    text(label, 330, 10, font, GRAY)
    right(formatBDTPlain(v), width - M - 8, 10)
    y -= 12
  }
  y -= 8
  page.drawRectangle({ x: 320, y: y - 8, width: width - M - 320, height: 24, color: GREEN })
  text('TOTAL PAID', 330, 11, bold, rgb(1, 1, 1))
  right(formatBDTPlain(bill.total), width - M - 8, 12, bold, rgb(1, 1, 1))

  y -= 40
  const method = bill.paymentMethod ?? 'CASH'
  text('Payment', M, 8, font, GRAY)
  y -= 13
  text(`${method === 'CASH' ? 'Cash' : method.charAt(0) + method.slice(1).toLowerCase()}${bill.trxId ? `  |  TrxID ${bill.trxId}` : ''}${bill.senderNumber ? `  |  From ${bill.senderNumber}` : ''}`, M, 10, bold)

  // PAID stamp
  page.drawRectangle({
    x: 360, y: 560, width: 170, height: 64, borderColor: rgb(0.75, 0.2, 0.1), borderWidth: 4, rotate: degrees(-14), opacity: 0,
    borderOpacity: 0.85,
  })
  page.drawText('PAID', { x: 392, y: 572, size: 44, font: bold, color: rgb(0.75, 0.2, 0.1), rotate: degrees(-14), opacity: 0.85 })

  page.drawText(ascii('Thank you for dining with us. This is a computer-generated invoice.'), {
    x: M, y: 48, size: 8, font, color: GRAY,
  })
  return pdf.save()
}
