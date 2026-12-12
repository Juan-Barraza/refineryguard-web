/**
 * Formas PROVISIONALES de /api/v1/materials. Salen de lo que muestran las pantallas 05 y 06 del diseño;
 * se reemplazan por los tipos generados desde OpenAPI (contracts-v1.0.0). No añadir campos inventados.
 * La interfaz no suma ni recalcula nada: stock, tránsito y posición llegan por separado tal cual los entrega Core.
 * Fechas civiles: ISO "YYYY-MM-DD". Periodos mensuales: "YYYY-MM".
 */
import type { ActionType, MaterialClass, RiskLevel } from '../../shared/types/domain'

export interface PolicyPair {
  pp: number
  sm: number
}

/** Qué sugiere Core para el material. `quantity` null = no es una compra o no hay evidencia. */
export interface Suggestion {
  action: ActionType
  quantity: number | null
  /** Plan de mantenimiento al que remite la sugerencia (clases D/E), p. ej. "D-2291". */
  planRef: string | null
}

export interface MaterialListItem {
  code: string
  description: string
  materialClass: MaterialClass
  unit: string
  stockOnHand: number
  inTransit: number
  position: number
  /** null = no aplica (clases D/E). */
  policy: PolicyPair | null
  suggestion: Suggestion | null
  risk: RiskLevel
}

export type MaterialSort = 'risk' | 'code' | 'stock' | 'suggestion'

export interface MaterialQuery {
  preferInTransit?: boolean
  materialClass?: MaterialClass
  q?: string
  sort: MaterialSort
  page: number
  pageSize: number
}

export interface MaterialPage {
  items: MaterialListItem[]
  /** Total que cumple los filtros. */
  total: number
  /** Total del catálogo sin filtros: es el número del título. */
  catalogTotal: number
  page: number
  pageSize: number
  asOf: string
  freshness: 'fresh' | 'stale'
}

export interface DemandPoint {
  period: string
  consumption: number
  demand: number
}

export interface ForecastPoint {
  period: string
  p10: number
  p50: number
  p90: number
}

export interface LeadTime {
  promisedDays: number
  avgDays: number
  p90Days: number
  /** Cantidad de entregas que sustentan el cálculo. */
  sample: number
}

export type OrderStatus = 'LATE' | 'ON_TIME' | 'PENDING_APPROVAL'

export interface OpenOrder {
  /** "OC-4471" o "SOL-1180". */
  id: string
  kind: 'PO' | 'REQUEST'
  quantity: number
  unit: string
  promisedDate?: string
  eta?: string
  issuedDate?: string
  note?: string
  status: OrderStatus
}

export interface MaterialDetail extends Omit<MaterialListItem, 'policy'> {
  /** Desde cuándo está agotado en bodega; null si hay stock. */
  indicators?: { forecast: { monthly_mean:number|null; method:string } | null; risk:number|null }
  stockoutSince: string | null
  /** Orden que explica el tránsito y su ETA revisada. */
  inTransitRef: string | null
  eta: string | null
  /** `proposed` null = Core no propone cambio. null = no aplica (D/E). */
  policy: { reference: PolicyPair; proposed: PolicyPair | null } | null
  activeRecommendation: { id: string; action: ActionType } | null
  /** Historia mensual (vacía = material sin historia). */
  demand: DemandPoint[]
  /** null = pronóstico no disponible. */
  forecast: ForecastPoint[] | null
  /** Primer periodo pronosticado: separa la historia del pronóstico. */
  forecastFrom: string | null
  leadTime: LeadTime | null
  openOrders: OpenOrder[]
}
