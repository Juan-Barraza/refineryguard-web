import type { ActionType, MaterialClass, RiskLevel } from '../../shared/types/domain'
import type { RecommendationQuery } from './types'

export const PAGE_SIZE = 7
export const CLASSES: MaterialClass[] = ['A', 'B', 'C', 'D', 'E']
export const ACTIONS: ActionType[] = ['BUY', 'EXPEDITE', 'REVIEW_POLICY', 'REVIEW_PLAN', 'NONE']
const RISKS: RiskLevel[] = ['critical', 'high', 'medium', 'low']

/** Opciones del filtro de riesgo. El valor viaja en la URL (`risk=critical,high`). */
export const RISK_FILTERS: ReadonlyArray<{ value: string; label: string }> = [
  { value: '', label: 'Todos' },
  { value: 'critical', label: 'Crítico' },
  { value: 'critical,high', label: 'Crítico + Alto' },
  { value: 'medium', label: 'Medio' },
  { value: 'low', label: 'Bajo' },
]

/** Los filtros viven en la URL: se pueden compartir, recargar y retomar tras un 401. */
export function parseQuery(params: URLSearchParams): RecommendationQuery {
  const materialClass = params.get('class')
  const action = params.get('action')
  const risk = (params.get('risk') ?? '').split(',').filter((value): value is RiskLevel => RISKS.includes(value as RiskLevel))
  const page = Number.parseInt(params.get('page') ?? '1', 10)
  return {
    materialClass: CLASSES.includes(materialClass as MaterialClass) ? (materialClass as MaterialClass) : undefined,
    action: ACTIONS.includes(action as ActionType) ? (action as ActionType) : undefined,
    risk: risk.length ? risk : undefined,
    q: params.get('q')?.trim() || undefined,
    page: Number.isFinite(page) && page > 0 ? page : 1,
    pageSize: PAGE_SIZE,
  }
}

export function toParams(query: Partial<RecommendationQuery>): URLSearchParams {
  const params = new URLSearchParams()
  if (query.materialClass) params.set('class', query.materialClass)
  if (query.action) params.set('action', query.action)
  if (query.risk?.length) params.set('risk', query.risk.join(','))
  if (query.q) params.set('q', query.q)
  if (query.page && query.page > 1) params.set('page', String(query.page))
  return params
}

export function hasActiveFilters(query: RecommendationQuery): boolean {
  return Boolean(query.materialClass || query.action || query.risk?.length || query.q)
}

/** Consulta para Core: mismos nombres de parámetro que la URL, más el tamaño de página. */
export function toApiQuery(query: RecommendationQuery): string {
  const params = toParams({ ...query, page: 1 })
  params.set('page', String(query.page))
  params.set('page_size', String(query.pageSize))
  return params.toString()
}
