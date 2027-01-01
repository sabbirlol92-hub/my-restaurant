'use client'
import useSWR from 'swr'
import type { Role } from '@prisma/client'
import { fetcher } from '@/lib/api-client'

export function useRole() {
  const { data, error } = useSWR<{ role: Role }>('/api/auth/me', fetcher)
  return { role: data?.role, error: error as Error | undefined }
}
