import type { Metadata } from 'next'
import Shop from '@/components/customer/shop'

export const metadata: Metadata = { manifest: '/shop.webmanifest' }

export default function Page() {
  return <Shop />
}
