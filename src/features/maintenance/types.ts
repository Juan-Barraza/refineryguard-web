/**
 * Formas PROVISIONALES de /api/v1/plans. Salen de lo que muestra la pantalla 10 del diseño;
 * se reemplazan por los tipos generados desde OpenAPI (contracts-v1.0.0). No añadir campos inventados.
 * La interfaz no calcula nada: el resumen, el estado del plan, la falta por línea, el primer faltante
 * y el impacto de cancelar los entrega Core. El color sale del estado que llega en el DTO.
 * Fechas civiles: ISO "YYYY-MM-DD".
 */

export type PlanKind = 'D' | 'E'
export type PlanStatus = 'COVERED' | 'COVERED_BY_TRANSIT' | 'AT_RISK' | 'CANCELLED' | 'EXECUTED'
export type DeadlineState = 'UPCOMING' | 'OVERDUE' | 'MET'

export interface PlanKpis {
  /** Líneas de material: planificado = reservado + tránsito a tiempo + faltante. */
  planned: number
  reserved: number
  transitOnTime: number
  shortfall: number
}

export interface FirstShortfall {
  materialCode: string
  quantity: number
  unit: string
}

export interface PlanSummary {
  /** "D-2291" o "E-0412". */
  id: string
  title: string
  kind: PlanKind
  requiredDate: string
  purchaseDeadline: string
  deadlineState: DeadlineState
  status: PlanStatus
  /** Primera línea con faltante, en el orden de Core. null = sin faltante. */
  firstShortfall: FirstShortfall | null
  /** Cuántas líneas tienen faltante. */
  shortfallLines: number
}

export interface PlanLine {
  materialCode: string
  description: string
  unit: string
  planned: number
  reserved: number
  inTransit: number
  /** El tránsito llega después de la fecha requerida: no cuenta como stock (se marca con «*»). */
  timely?: number
  transitLate: boolean
  transitEta: string | null
  shortfall: number
}

export interface PlanDetail extends PlanSummary {
  version?: number
  rawStatus?: string
  lines: PlanLine[]
}

export interface PlanCalendar {
  kpis: PlanKpis
  /** Planes con alguna fecha dentro del rango pedido. */
  plans: PlanSummary[]
  asOf: string
  freshness: 'fresh' | 'stale'
}

export interface CancellationImpact {
  linkedOrders: Array<{ id: string; supplierName: string; quantity: number; unit: string }>
  releasedReservations: Array<{ materialCode: string }>
  affectedRecommendations: Array<{ id: string; newAction: string }>
}

export interface CancelPlanPayload {
  reason: string
}

export type CalendarView = 'month' | 'week' | 'list'
