import type { Role } from '@prisma/client'

export type Permission =
  | 'live.view'
  | 'orders.view'
  | 'orders.manage'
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

const ALL: Permission[] = [
  'live.view', 'orders.view', 'orders.manage', 'billing.verify', 'billing.refund', 'tables.close',
  'tables.force_release', 'tables.manage', 'menu.manage', 'settings.manage', 'staff.manage',
  'alerts.manage', 'chat.manage', 'kds.use', 'dispatch.update', 'audit.view',
]

export const ROLE_PERMISSIONS: Record<Role, Permission[]> = {
  OWNER: ALL,
  MANAGER: ALL,
  CASHIER: ['live.view', 'orders.view', 'orders.manage', 'billing.verify', 'tables.close', 'alerts.manage', 'chat.manage'],
  WAITER: ['live.view', 'orders.view', 'tables.close', 'alerts.manage', 'chat.manage'],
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
  return '/admin'
}
