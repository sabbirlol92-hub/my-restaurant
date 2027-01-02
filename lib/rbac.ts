import type { Role } from '@prisma/client'

export type Permission =
  | 'live.view'
  | 'orders.view'
  | 'orders.manage'
  | 'orders.create'
  | 'billing.verify'
  | 'billing.refund'
  | 'tables.close'
  | 'tables.force_release'
  | 'tables.manage'
  | 'menu.manage'
  | 'settings.manage'
  | 'staff.manage'
  | 'alerts.manage'
  | 'chat.manage'
  | 'kds.use'
  | 'dispatch.update'
  | 'audit.view'
  | 'reports.view'

const ALL: Permission[] = [
  'live.view', 'orders.view', 'orders.manage', 'orders.create', 'billing.verify', 'billing.refund', 'tables.close',
  'tables.force_release', 'tables.manage', 'menu.manage', 'settings.manage', 'staff.manage',
  'alerts.manage', 'chat.manage', 'kds.use', 'dispatch.update', 'audit.view', 'reports.view',
]

export const ROLE_PERMISSIONS: Record<Role, Permission[]> = {
  OWNER: ALL,
  MANAGER: ALL,
  CASHIER: ['orders.create', 'orders.view', 'orders.manage', 'billing.verify', 'tables.close', 'alerts.manage', 'chat.manage'],
  WAITER: ['orders.create', 'live.view', 'orders.view', 'tables.close', 'alerts.manage', 'chat.manage'],
  RIDER: ['orders.view', 'dispatch.update'],
  KITCHEN: ['kds.use'],
}

export function can(role: Role, perm: Permission) {
  return ROLE_PERMISSIONS[role].includes(perm)
}

/** Managers may not create, edit, or disable Owners or grant the Owner role. */
export function canManageRole(actor: Role, target: Role) {
  if (actor === 'OWNER') return true
  if (actor === 'MANAGER') return target !== 'OWNER'
  return false
}

export function homeFor(role: Role) {
  if (role === 'KITCHEN') return '/kitchen'
  if (role === 'RIDER') return '/admin/online'
  if (role === 'WAITER') return '/admin/floor'
  if (role === 'CASHIER') return '/admin/cashier'
  return '/admin'
}

/** Which permission opens each staff page. Any one of the listed permissions is enough. */
export const PAGE_PERMISSIONS: Record<string, Permission[]> = {
  '/admin/cashier': ['billing.verify'],
  '/admin/takeaway': ['orders.manage'],
  '/admin/orders': ['orders.manage'],
  '/admin': ['billing.verify'],
  '/admin/floor': ['live.view'],
  '/admin/waiter': ['orders.create'],
  '/admin/history': ['reports.view'],
  '/admin/dayend': ['reports.view'],
  '/admin/insights': ['reports.view'],
  '/admin/stock': ['reports.view'],
  '/admin/online': ['orders.manage', 'dispatch.update'],
  '/kitchen': ['kds.use'],
  '/admin/tables': ['tables.manage'],
  '/admin/menu': ['menu.manage'],
  '/admin/staff': ['staff.manage'],
  '/admin/manage': ['settings.manage'],
  '/admin/settings': ['settings.manage'],
  '/admin/storage': ['settings.manage'],
  '/admin/theme': ['settings.manage'],
  '/admin/reports': ['reports.view'],
  '/admin/expenses': ['reports.view'],
}

export const canOpen = (role: Role, path: string) => !!PAGE_PERMISSIONS[path]?.some((p) => can(role, p))
