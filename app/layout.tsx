import { Analytics } from '@vercel/analytics/next'
import type { Metadata, Viewport } from 'next'
import { Hind_Siliguri, Space_Grotesk } from 'next/font/google'
import './globals.css'
import { RegisterSW } from '@/components/register-sw'

const space = Space_Grotesk({ subsets: ['latin'], variable: '--font-space', display: 'swap' })
const hind = Hind_Siliguri({ subsets: ['bengali', 'latin'], weight: ['400', '500', '600', '700'], variable: '--font-hind', display: 'swap' })

export const metadata: Metadata = {
  manifest: '/manifest.webmanifest',
  title: 'Shorshe Kitchen — Order Dine-in, Delivery & Pickup',
  description:
    'Scan your table QR or tap NFC to order at Shorshe Kitchen, Dhanmondi. Delivery and pickup across Dhaka with bKash, Nagad, Rocket or cash.',
  generator: 'v0.app',
}

export const viewport: Viewport = {
  themeColor: '#1f5a3d',
  width: 'device-width',
  initialScale: 1,
}

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en" className={`${space.variable} ${hind.variable} bg-background`}>
      <body className="antialiased">
        {children}
        <RegisterSW />
        {process.env.NODE_ENV === 'production' && <Analytics />}
      </body>
    </html>
  )
}
