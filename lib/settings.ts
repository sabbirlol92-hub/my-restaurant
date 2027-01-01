import 'server-only'
import { prisma } from '@/lib/db'

export type Theme = {
  preset: 'light' | 'dark' | 'warm'
  primary: string
  accent: string
  button: string
  fontEn: 'space-grotesk' | 'hind-siliguri'
  fontBn: 'hind-siliguri' | 'system'
}

export const DEFAULT_THEME: Theme = {
  preset: 'warm',
  primary: '#1F5A3D',
  accent: '#E0A526',
  button: '#1F5A3D',
  fontEn: 'space-grotesk',
  fontBn: 'hind-siliguri',
}

export async function getSettings() {
  const s = await prisma.settings.findUnique({ where: { id: 1 } })
  if (!s) throw new Error('Settings row missing — run the seed script')
  return s
}

export function parseTheme(raw: unknown): Theme {
  const t = (raw ?? {}) as Partial<Theme>
  return { ...DEFAULT_THEME, ...t }
}

/** Public, non-sensitive subset safe to send to customers. */
export async function getPublicSettings() {
  const s = await getSettings()
  return {
    restaurantName: s.restaurantName,
    restaurantNameBn: s.restaurantNameBn,
    tagline: s.tagline,
    taglineBn: s.taglineBn,
    address: s.address,
    phone: s.phone,
    vatPercent: s.vatPercent,
    serviceChargePercent: s.serviceChargePercent,
    serviceChargeDineInOnly: s.serviceChargeDineInOnly,
    logoUrl: s.logoUrl,
    theme: parseTheme(s.theme),
    payments: {
      cash: s.cashEnabled,
      wallets: [
        { method: 'BKASH' as const, enabled: s.bkashEnabled && !!s.bkashNumber, number: s.bkashNumber, label: s.bkashLabel, qrUrl: s.bkashQrUrl },
        { method: 'NAGAD' as const, enabled: s.nagadEnabled && !!s.nagadNumber, number: s.nagadNumber, label: s.nagadLabel, qrUrl: s.nagadQrUrl },
        { method: 'ROCKET' as const, enabled: s.rocketEnabled && !!s.rocketNumber, number: s.rocketNumber, label: s.rocketLabel, qrUrl: s.rocketQrUrl },
      ].filter((w) => w.enabled),
    },
  }
}

export type PublicSettings = Awaited<ReturnType<typeof getPublicSettings>>
