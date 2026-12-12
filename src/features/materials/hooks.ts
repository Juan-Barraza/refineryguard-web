import { keepPreviousData, useMutation, useQuery } from '@tanstack/react-query'
import { useRef } from 'react'
import { apiGet } from '../../shared/api/client'
import { isApiError } from '../../shared/errors/ApiError'
import { useSession } from '../auth/session'
import type { DemoResult } from '../recommendations/types'
import { csvFileName, downloadCsv, toCsv } from './csv'
import { materialsDemo } from './demo'
import { EXPORT_LIMIT, toApiQuery } from './filters'
import type { MaterialDetail, MaterialListItem, MaterialPage, MaterialQuery } from './types'
import { demoLatency } from '../../shared/api/demoLatency'

/** Mismo patrón que recomendaciones: modo demo → datos de ejemplo marcados; modo core → /api/v1. */

/** Un reintento ante fallos transitorios y después error; 401/403/404 no se reintentan. */
function retryOnce(failureCount: number, error: unknown): boolean {
  if (isApiError(error) && [401, 403, 404].includes(error.status)) return false
  return failureCount < 1
}

export function useMaterials(query: MaterialQuery, options: { enabled?: boolean } = {}) {
  const { session } = useSession()
  const mode = session?.mode
  return useQuery<DemoResult<MaterialPage>>({
    queryKey: ['materials', mode, query],
    enabled: Boolean(mode) && options.enabled !== false,
    retry: retryOnce,
    retryDelay: 800,
    placeholderData: keepPreviousData,
    queryFn: async ({ signal }) => {
      if (mode === 'demo') { await demoLatency(); return { data: materialsDemo.list(query), isDemo: true } }
      return { data: await apiGet<MaterialPage>(`/materials?${toApiQuery(query)}`, signal), isDemo: false }
    },
  })
}

export function useMaterial(code: string) {
  const { session } = useSession()
  const mode = session?.mode
  return useQuery<DemoResult<MaterialDetail>>({
    queryKey: ['material', mode, code],
    enabled: Boolean(mode),
    retry: retryOnce,
    retryDelay: 800,
    queryFn: async ({ signal }) => {
      if (mode === 'demo') { await demoLatency(); return { data: materialsDemo.get(code), isDemo: true } }
      return { data: await apiGet<MaterialDetail>(`/materials/${encodeURIComponent(code)}`, signal), isDemo: false }
    },
  })
}

/** Todo lo filtrado, página a página, hasta el tope. Cuando Core ofrezca exportación, cambia solo este punto. */
async function fetchAllMaterials(query: MaterialQuery): Promise<{ items: MaterialListItem[]; truncated: boolean }> {
  const items: MaterialListItem[] = []
  const pageSize = 100
  for (let page = 1; ; page++) {
    const result = await apiGet<MaterialPage>(`/materials?${toApiQuery({ ...query, page, pageSize })}`)
    items.push(...result.items)
    if (items.length >= result.total || result.items.length === 0) return { items, truncated: false }
    if (items.length >= EXPORT_LIMIT) return { items: items.slice(0, EXPORT_LIMIT), truncated: true }
  }
}

export interface ExportResult {
  count: number
  truncated: boolean
}

/** «Exportar CSV»: baja todo lo filtrado, no solo la página visible. Un solo envío a la vez. */
export function useMaterialsExport(query: MaterialQuery) {
  const { session } = useSession()
  const mode = session?.mode
  const inFlight = useRef(false)

  return useMutation<ExportResult, Error>({
    mutationFn: async () => {
      if (inFlight.current) throw new Error('Ya hay una exportación en curso')
      inFlight.current = true
      try {
        const demo = mode === 'demo'
        const { items, truncated } = demo
          ? { items: materialsDemo.listAll(query), truncated: false }
          : await fetchAllMaterials(query)
        downloadCsv(toCsv(items, { demo }), csvFileName(new Date(), demo))
        return { count: items.length, truncated }
      } finally {
        inFlight.current = false
      }
    },
  })
}
