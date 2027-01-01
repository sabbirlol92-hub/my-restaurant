import { json, route } from '@/lib/http'
import { getPublicSettings, getSettings } from '@/lib/settings'

export const GET = route(async () => json({ ...(await getPublicSettings()).payments, online: (await getSettings()).onlineOrderingEnabled }))
