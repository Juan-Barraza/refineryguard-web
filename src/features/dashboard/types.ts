/**
 * Forma provisional de GET /api/v1/dashboard.
 * Se reemplaza por los tipos generados desde OpenAPI (contracts-v1.0.0) en cuanto estén disponibles.
 * Porcentajes: fracciones (0.91 = 91 %). Fechas civiles: ISO "YYYY-MM-DD". Moneda: COP completo.
 */
import type { ActionType, RiskLevel } from '../../shared/types/domain'

/** El indicador de servicio del dashboard solo reporta A–C. */
export type ServiceClass = 'A' | 'B' | 'C'
export type { ActionType, RiskLevel }

export interface RiskRow {
  materialClass: ServiceClass
  total: number
  critical: number
  high: number
  medium: number
  low: number
}

export interface PriorityItem {
  code: string
  description: string
  action: ActionType
  risk: RiskLevel
  dueDate: string | null
}

export interface DashboardDto {
  asOf: string
  freshness: 'fresh' | 'stale'
  materialCount: number
  capital: { cop: number; changeFraction: number | null; comparedToPeriod: string | null }
  criticalShortfalls: { count: number; byClass: Partial<Record<ServiceClass, number>> }
  ordersOnTime: { rate: number | null; onTime: number; closed: number; period: string }
  openPurchases: { count: number; committedCop: number }
  maintenancePlansAtRisk: { atRisk: number; total: number; deadlineWithinDays: number }
  criticalRecommendations: { count: number; analyzedAt: string }
  service: {
    average: number | null
    byClass: Record<ServiceClass, number | null>
    noDemand: number | null
  }
  riskByClass: RiskRow[]
  priorities: PriorityItem[]
}

export interface DashboardResult {
  data: DashboardDto
  isDemo: boolean
}
