import { json, route } from '@/lib/http'
import { getPublicSettings, getSettings } from '@/lib/settings'

export const GET = route(async () => {
  const s = await getPublicSettings()
  const { restaurantName, restaurantNameBn, tagline, taglineBn } = s
  return json({ ...s.payments, restaurantName, restaurantNameBn, tagline, taglineBn, online: (await getSettings()).onlineOrderingEnabled })
})
