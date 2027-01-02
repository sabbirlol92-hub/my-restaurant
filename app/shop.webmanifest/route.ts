import { getPublicSettings } from '@/lib/settings'

export const dynamic = 'force-dynamic'

// Customer app: opens the online order page, named from admin settings.
export async function GET() {
  const s = await getPublicSettings()
  return Response.json({ id: '/', name: s.restaurantName, short_name: s.restaurantName, start_url: '/', display: 'standalone', background_color: '#fbf3ea', theme_color: '#9e3b20',
    icons: [192, 512].map((n) => ({ src: `/icon-${n}.png`, sizes: `${n}x${n}`, type: 'image/png' })) }, { headers: { 'Content-Type': 'application/manifest+json' } })
}
