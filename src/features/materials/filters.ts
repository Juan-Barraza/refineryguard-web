import type { MaterialClass } from '../../shared/types/domain'
import { MATERIAL_CLASSES } from '../../shared/components/ClassChips'
import type { MaterialQuery, MaterialSort } from './types'

export const PAGE_SIZE = 10
export const SORTS: MaterialSort[] = ['risk', 'code', 'stock', 'suggestion']
export const DEFAULT_SORT: MaterialSort = 'risk'
/** Tope de filas al exportar contra Core mientras no exista un endpoint de exportación. */
export const EXPORT_LIMIT = 1000

/** Los filtros viven en la URL: se pueden compartir, recargar y retomar tras un 401. */
export function parseQuery(params: URLSearchParams): MaterialQuery {
  const materialClass = params.get('class')
  const sort = params.get('sort')
  const page = Number.parseInt(params.get('page') ?? '1', 10)
  return {
    materialClass: MATERIAL_CLASSES.includes(materialClass as MaterialClass) ? (materialClass as MaterialClass) : undefined,
    q: params.get('q')?.trim() || undefined,
    sort: SORTS.includes(sort as MaterialSort) ? (sort as MaterialSort) : DEFAULT_SORT,
    page: Number.isFinite(page) && page > 0 ? page : 1,
    pageSize: PAGE_SIZE,
  }
}

export function toParams(query: Partial<MaterialQuery>): URLSearchParams {
  const params = new URLSearchParams()
  if (query.materialClass) params.set('class', query.materialClass)
  if (query.q) params.set('q', query.q)
  if (query.sort && query.sort !== DEFAULT_SORT) params.set('sort', query.sort)
  if (query.page && query.page > 1) params.set('page', String(query.page))
  return params
}

export function hasActiveFilters(query: MaterialQuery): boolean {
  return Boolean(query.materialClass || query.q)
}

/** Consulta para Core: mismos nombres de parámetro que la URL, más el tamaño de página. */
export function toApiQuery(query: MaterialQuery): string {
  const params = toParams({ ...query, page: 1 })
  params.set('sort', query.sort)
  params.set('page', String(query.page))
  params.set('page_size', String(query.pageSize))
  return params.toString()
}
