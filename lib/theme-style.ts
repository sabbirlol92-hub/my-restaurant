import type { CSSProperties } from 'react'
import type { Theme } from '@/lib/settings'

const PRESETS: Record<Theme['preset'], Record<string, string>> = {
  warm: {
    '--background': '#f3f5f1', '--foreground': '#14201a', '--card': '#ffffff', '--card-foreground': '#14201a',
    '--muted': '#e9ede7', '--muted-foreground': '#56635b', '--secondary': '#e4e9e3', '--secondary-foreground': '#14201a',
    '--border': '#d8dfd6', '--input': '#cfd7cd', '--popover': '#ffffff', '--popover-foreground': '#14201a',
  },
  light: {
    '--background': '#ffffff', '--foreground': '#111714', '--card': '#f7f8f6', '--card-foreground': '#111714',
    '--muted': '#f0f2ef', '--muted-foreground': '#59645d', '--secondary': '#eef1ed', '--secondary-foreground': '#111714',
    '--border': '#e1e5df', '--input': '#d6dcd4', '--popover': '#ffffff', '--popover-foreground': '#111714',
  },
  dark: {
    '--background': '#0f1412', '--foreground': '#eef1ec', '--card': '#18201b', '--card-foreground': '#eef1ec',
    '--muted': '#1e2621', '--muted-foreground': '#9ba79f', '--secondary': '#232c26', '--secondary-foreground': '#eef1ec',
    '--border': '#2b352f', '--input': '#34403a', '--popover': '#18201b', '--popover-foreground': '#eef1ec',
  },
}

const HEX = /^#[0-9a-fA-F]{6}$/

function readableOn(hex: string) {
  const n = Number.parseInt(hex.slice(1), 16)
  const [r, g, b] = [(n >> 16) & 255, (n >> 8) & 255, n & 255]
  return (r * 299 + g * 587 + b * 114) / 1000 > 150 ? '#14110a' : '#ffffff'
}

export function themeStyle(theme: Theme): CSSProperties {
  const brand = HEX.test(theme.primary) ? theme.primary : '#1f5a3d'
  const button = HEX.test(theme.button) ? theme.button : brand
  const accent = HEX.test(theme.accent) ? theme.accent : '#e0a526'
  const space = 'var(--font-space)'
  const hind = theme.fontBn === 'system' ? "'Noto Sans Bengali', system-ui" : 'var(--font-hind)'
  const family = theme.fontEn === 'hind-siliguri' ? `${hind}, ${space}, sans-serif` : `${space}, ${hind}, sans-serif`
  return {
    ...PRESETS[theme.preset],
    '--brand': brand,
    '--brand-foreground': readableOn(brand),
    '--primary': button,
    '--primary-foreground': readableOn(button),
    '--ring': button,
    '--accent': accent,
    '--accent-foreground': readableOn(accent),
    colorScheme: theme.preset === 'dark' ? 'dark' : 'light',
    fontFamily: family,
  } as CSSProperties
}
