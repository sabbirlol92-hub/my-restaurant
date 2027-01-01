import 'server-only'
import type { loadBillView } from '@/lib/bill-access'

type BillView = Awaited<ReturnType<typeof loadBillView>>

/** Customer-safe projection: no device hashes, staff ids, or other guests' secrets. */
export function toCustomerBill(bill: BillView, deviceHash: string | null) {
  const isPrimary = !!deviceHash && bill.tableSession?.primaryDeviceHash === deviceHash
  return {
    id: bill.id,
    billNumber: bill.billNumber,
    mode: bill.mode,
    tableNumber: bill.tableNumber,
    customerName: bill.customerName,
    customerPhone: bill.customerPhone,
    address: bill.address,
    zone: bill.zone ? { name: bill.zone.name, nameBn: bill.zone.nameBn, etaMinutes: bill.zone.etaMinutes } : null,
    pickupTime: bill.pickupTime,
    subtotal: bill.subtotal,
    vat: bill.vat,
    serviceCharge: bill.serviceCharge,
    deliveryFee: bill.deliveryFee,
    total: bill.total,
    discount: bill.discount,
    status: bill.status,
    paymentMethod: bill.paymentMethod,
    trxId: bill.trxId,
    paidAt: bill.paidAt,
    createdAt: bill.createdAt,
    sessionStatus: bill.tableSession?.status ?? null,
    sessionPin: isPrimary ? bill.tableSession?.sessionPin ?? null : null,
    orders: bill.orders.map((o) => ({
      id: o.id,
      orderNumber: o.orderNumber,
      status: o.status,
      rejectedReason: o.rejectedReason,
      createdAt: o.createdAt,
      subtotal: o.subtotal,
      items: o.items.map((i) => ({
        id: i.id, name: i.name, nameBn: i.nameBn, qty: i.qty, unitPrice: i.unitPrice, lineTotal: i.lineTotal,
        modifiers: i.modifiers as { group: string; groupBn: string; name: string; nameBn: string; price: number }[],
        notes: i.notes,
      })),
    })),
  }
}

export type CustomerBill = ReturnType<typeof toCustomerBill>
