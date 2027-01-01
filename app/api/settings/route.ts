import { json, route } from '@/lib/http'
import { getPublicSettings } from '@/lib/settings'

export const GET = route(async () => json((await getPublicSettings()).payments))
