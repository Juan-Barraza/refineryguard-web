import { keepPreviousData, useQuery } from '@tanstack/react-query'
import { apiGet } from '../../shared/api/client'
import { isApiError } from '../../shared/errors/ApiError'
import { useSession } from '../auth/session'
import type { DemoResult } from '../recommendations/types'
import { suppliersDemo } from './demo'
import type { SupplierPage } from './types'
import { demoLatency } from '../../shared/api/demoLatency'

export const SUPPLIERS_PAGE_SIZE = 6

function retryOnce(failureCount: number, error: unknown): boolean {
  if (isApiError(error) && [401, 403, 404].includes(error.status)) return false
  return failureCount < 1
}

/** Modo demo → datos de ejemplo marcados; modo core → /api/v1/suppliers. */
export function useSuppliers(page: number) {
  const { session } = useSession()
  const mode = session?.mode
  return useQuery<DemoResult<SupplierPage>>({
    queryKey: ['suppliers', mode, page],
    enabled: Boolean(mode),
    retry: retryOnce,
    retryDelay: 800,
    placeholderData: keepPreviousData,
    queryFn: async ({ signal }) => {
      if (mode === 'demo') { await demoLatency(); return { data: suppliersDemo.list(page, SUPPLIERS_PAGE_SIZE), isDemo: true } }
      return { data: await apiGet<SupplierPage>(`/suppliers?page=${page}&pageSize=${SUPPLIERS_PAGE_SIZE}`, signal), isDemo: false }
    },
  })
}
