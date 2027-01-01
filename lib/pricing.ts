import 'server-only'
import { z } from 'zod'
import type { OrderMode, Prisma } from '@prisma/client'
import { prisma } from '@/lib/db'
import { HttpError } from '@/lib/http'

type Tx = Prisma.TransactionClient | typeof prisma

export const cartLineSchema = z.discriminatedUnion('kind', [
  z.object({
    kind: z.literal('item'),
    menuItemId: z.string().min(1).max(40),
    qty: z.number().int().min(1).max(20),
    optionIds: z.array(z.string().max(40)).max(20).default([]),
    notes: z.string().trim().max(200).optional(),
  }),
  z.object({
    kind: z.literal('combo'),
    comboId: z.string().min(1).max(40),
    qty: z.number().int().min(1).max(10),
    selections: z.record(z.string().max(40), z.array(z.string().max(40)).max(50)),
    notes: z.string().trim().max(200).optional(),
  }),
])
export type CartLineInput = z.infer<typeof cartLineSchema>

export const MAX_LINES = 30
export const MAX_TOTAL_QTY = 60

export type PricedLine = {
  menuItemId: string | null
  comboTemplateId: string | null
  name: string
  nameBn: string
  qty: number
  unitPrice: number
  lineTotal: number
  modifiers: { group: string; groupBn: string; name: string; nameBn: string; price: number }[]
  notes: string | null
  station: string
}

/** Server-authoritative pricing: every price comes from the database, never the client. */
export async function priceLines(lines: CartLineInput[]): Promise<{ lines: PricedLine[]; subtotal: number }> {
  if (lines.length === 0) throw new HttpError(400, 'Your cart is empty')
  if (lines.length > MAX_LINES) throw new HttpError(400, 'Too many items in one order')
  const totalQty = lines.reduce((s, l) => s + l.qty, 0)
  if (totalQty > MAX_TOTAL_QTY) throw new HttpError(400, `Orders are limited to ${MAX_TOTAL_QTY} items`)

  const itemIds = lines.filter((l) => l.kind === 'item').map((l) => l.menuItemId)
  const comboIds = lines.filter((l) => l.kind === 'combo').map((l) => l.comboId)

  const [items, combos] = await Promise.all([
    prisma.menuItem.findMany({
      where: { id: { in: itemIds } },
      include: { category: true, modifierGroups: { include: { options: true } } },
    }),
    prisma.comboTemplate.findMany({
      where: { id: { in: comboIds } },
      include: { steps: { include: { options: true }, orderBy: { sort: 'asc' } } },
    }),
  ])

  const priced: PricedLine[] = []
  for (const line of lines) {
    if (line.kind === 'item') {
      const item = items.find((i) => i.id === line.menuItemId)
      if (!item || !item.active || !item.inStock || !item.category.active) {
        throw new HttpError(409, `${item?.name ?? 'An item'} is no longer available`, 'ITEM_UNAVAILABLE')
      }
      const chosen = new Set(line.optionIds)
      const modifiers: PricedLine['modifiers'] = []
      let known = 0
      for (const group of item.modifierGroups) {
        const picks = group.options.filter((o) => chosen.has(o.id))
        known += picks.length
        if (picks.length < group.minSelect || picks.length > group.maxSelect) {
          throw new HttpError(400, `Please choose ${group.name} for ${item.name}`)
        }
        for (const o of picks) modifiers.push({ group: group.name, groupBn: group.nameBn, name: o.name, nameBn: o.nameBn, price: o.price })
      }
      if (known !== chosen.size) throw new HttpError(400, 'Invalid option selected')
      const unit = item.price + modifiers.reduce((s, m) => s + m.price, 0)
      priced.push({
        menuItemId: item.id, comboTemplateId: null, name: item.name, nameBn: item.nameBn, qty: line.qty,
        unitPrice: unit, lineTotal: unit * line.qty, modifiers, notes: line.notes || null, station: item.station,
      })
    } else {
      const combo = combos.find((c) => c.id === line.comboId)
      if (!combo || !combo.active) throw new HttpError(409, 'This platter is no longer available', 'ITEM_UNAVAILABLE')
      const stepIds = new Set(combo.steps.map((s) => s.id))
      if (Object.keys(line.selections).some((k) => !stepIds.has(k))) throw new HttpError(400, 'Invalid platter selection')
      const modifiers: PricedLine['modifiers'] = []
      for (const step of combo.steps) {
        const ids = line.selections[step.id] ?? [] // repeats mean quantity
        const picks = step.options.filter((o) => o.active && ids.includes(o.id))
        if (ids.some((id) => !picks.some((o) => o.id === id))) throw new HttpError(400, `Invalid choice for ${step.name}`)
        if (ids.length < step.minSelect || ids.length > step.maxSelect) {
          throw new HttpError(400, `Please complete the ${step.name} step`)
        }
        for (const o of picks) {
          const n = ids.filter((id) => id === o.id).length
          const times = n > 1 ? `${n}× ` : ''
          modifiers.push({ group: step.name, groupBn: step.nameBn, name: times + o.name, nameBn: times + o.nameBn, price: o.price * n })
        }
      }
      const unit = Math.max(0, combo.basePrice + modifiers.reduce((s, m) => s + m.price, 0))
      priced.push({
        menuItemId: null, comboTemplateId: combo.id, name: combo.name, nameBn: combo.nameBn, qty: line.qty,
        unitPrice: unit, lineTotal: unit * line.qty, modifiers, notes: line.notes || null, station: combo.station,
      })
    }
  }
  return { lines: priced, subtotal: priced.reduce((s, l) => s + l.lineTotal, 0) }
}

/** Recomputes a bill's totals from its live (non-rejected) orders and current settings. */
export async function recomputeBill(tx: Tx, billId: string) {
  const [bill, settings] = await Promise.all([
    tx.bill.findUniqueOrThrow({ where: { id: billId }, include: { orders: true, zone: true } }),
    tx.settings.findUniqueOrThrow({ where: { id: 1 } }),
  ])
  const subtotal = bill.orders
    .filter((o) => o.status !== 'REJECTED' && o.status !== 'CANCELLED')
    .reduce((s, o) => s + o.subtotal, 0)
  const applyService = settings.serviceChargePercent > 0 && (bill.mode === 'DINE_IN' || !settings.serviceChargeDineInOnly)
  const serviceCharge = applyService ? Math.round((subtotal * settings.serviceChargePercent) / 100) : 0
  const vat = Math.round(((subtotal + serviceCharge) * settings.vatPercent) / 100)
  let deliveryFee = 0
  if (bill.mode === 'DELIVERY' && bill.zone && subtotal > 0) {
    deliveryFee = bill.zone.freeAbove != null && subtotal >= bill.zone.freeAbove ? 0 : bill.zone.fee
  }
  const total = Math.max(0, subtotal + serviceCharge + vat + deliveryFee - bill.discount)
  return tx.bill.update({ where: { id: billId }, data: { subtotal, serviceCharge, vat, deliveryFee, total } })
}

export function modeLabel(mode: OrderMode, tableNumber?: number | null) {
  if (mode === 'DINE_IN') return `DINE-IN Table ${tableNumber ?? '?'}`
  return mode
}
