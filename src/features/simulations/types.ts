/**
 * Formas PROVISIONALES de /api/v1/simulations. Salen de lo que muestra la pantalla 07 del diseño;
 * se reemplazan por los tipos generados desde OpenAPI (contracts-v1.0.0). No añadir campos inventados.
 * La interfaz no resta ni recalcula: las diferencias (`delta`) llegan ya calculadas por Core.
 * Niveles de servicio: fracción (0.91 = 91 %). Dinero: COP completos. null = sin dato (se muestra «N/A»).
 * Periodos mensuales: "YYYY-MM". Timestamps: ISO con zona.
 */

export type SimulationStatus = 'RUNNING' | 'SUCCEEDED' | 'FAILED'
export type CostScenario = 'BASE' | 'HIGH' | 'LOW'

export interface SimulationAssumptions {
  horizonMonths: number
  costScenario: CostScenario
  /** Iteraciones Monte Carlo (n). */
  iterations: number
  seed: number
  periodFrom: string
  periodTo: string
  /** "1.4" → se muestra «analytics v1.4». */
  analyticsVersion: string
}

export interface PolicyResult {
  serviceLevel: number | null
  /** Materiales-mes con faltante. */
  shortfallMaterialMonths: number | null
  avgCapitalCop: number | null
  hypotheticalCostCop: number | null
}

export type PolicyDelta = PolicyResult

export interface Band {
  p10: number
  p50: number
  p90: number
}

export interface MonthlyService {
  period: string
  reference: Band | null
  candidate: Band | null
}

export interface MaterialService {
  code: string
  description: string
  reference: number | null
  candidate: number | null
}

export interface SimulationDetail {
  id: string
  status: SimulationStatus
  /** 0–1 mientras corre; null si no se conoce. */
  progress: number | null
  finishedAt: string | null
  assumptions: SimulationAssumptions
  reference: PolicyResult
  candidate: PolicyResult
  delta: PolicyDelta
  monthly: MonthlyService[]
  byMaterial: MaterialService[]
  /** Propuesta de revisión ya enviada; null = aún no. */
  proposal: { sentAt: string; recommendationCount: number } | null
}

export interface PolicyReviewPayload {
  reason: string
}
