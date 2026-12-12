/**
 * Formas PROVISIONALES de /api/v1/recommendations y /api/v1/jobs.
 * Se reemplazan por los tipos generados desde OpenAPI (contracts-v1.0.0). No añadir campos inventados.
 * Cantidades: null = Core no tiene evidencia (se muestra «Sin evidencia», nunca 0).
 * Fechas civiles: ISO "YYYY-MM-DD". Timestamps: ISO con zona.
 */
import type { ActionType, MaterialClass, RecommendationStatus, RiskLevel } from '../../shared/types/domain'
import type { Role } from '../../shared/types/roles'

export type { RecommendationStatus }

export interface RecommendationListItem {
  coreStatus?: string
  id: string
  materialCode: string
  description: string
  materialClass: MaterialClass
  action: ActionType
  quantity: number | null
  unit: string
  dueDate: string | null
  risk: RiskLevel
  /** "Compras · L. Pérez"; null si no hay responsable. */
  owner: string | null
  status: RecommendationStatus
}

export interface RecommendationQuery {
  materialClass?: MaterialClass
  action?: ActionType
  /** Uno o varios niveles; vacío = todos. */
  risk?: RiskLevel[]
  q?: string
  page: number
  pageSize: number
}

export interface RecommendationPage {
  items: RecommendationListItem[]
  total: number
  page: number
  pageSize: number
  /** Conteo por acción sobre todas las recomendaciones, sin filtros. Lo entrega Core. */
  summary: { byAction: Record<ActionType, number> }
  /** Momento del análisis que originó los datos. */
  asOf: string
  freshness: 'fresh' | 'stale'
}

export interface EvidenceDto {
  stockOnHand: number | null
  inTransit: number | null
  /** Orden que explica el tránsito, p. ej. "OC-4471". */
  inTransitRef: string | null
  /** Posición de inventario según Core (no se calcula en la UI). */
  position: number | null
  /** null = no aplicable (materiales D/E). */
  policy: { pp: number | null; sm: number | null } | null
  avgMonthlyConsumption: number | null
  supplierEta: string | null
}

export type FlowStepState = 'done' | 'current' | 'skipped' | 'waiting' | 'rejected'

export interface FlowStep {
  key: string
  label: string
  state: FlowStepState
  /** Quién: "JOB-7731 · Core", "M. Gómez", "Compras · L. Pérez". */
  actor: string
  actorRole?: Role
  /** Texto corto a la derecha cuando no hay hora: "Pendiente", "No aplica", "En espera", "En curso". */
  tag?: string
  note?: string
  /** Hora del hecho cuando está completado. */
  at?: string
}

export interface AuditEntry {
  at: string
  actor: string
  text: string
  /** Versión de la recomendación sobre la que se actuó. */
  version: number
}

export interface Decision {
  kind: 'approved' | 'rejected' | 'validated'
  by: string
  byRole: Role
  at: string
  reason: string
  /** Consecuencia confirmada por Core, p. ej. "Compras ya fue notificada…". */
  followUp: string | null
}

export interface ProjectionSeries {
  key: 'physical' | 'withOrder' | 'expedited' | 'safety'
  label: string
  values: number[]
}

export interface StockProjection {
  unit: string
  days: string[]
  series: ProjectionSeries[]
  planNeed: { date: string; label: string } | null
  gap: { from: string; to: string; label: string } | null
  note: { date: string; text: string } | null
}

export interface RecommendationDetail extends RecommendationListItem {
  core?: import('../../shared/api/catalog').Rec
  material?: import('../../shared/api/catalog').Material
  version: number
  title: string
  /** Fecha objetivo (recepción o ejecución) propuesta por Core. */
  targetDate: string | null
  /** Motivo escrito por Core. */
  reason: string | null
  evidence: EvidenceDto
  flow: FlowStep[]
  audit: AuditEntry[]
  decision: Decision | null
  projection: StockProjection | null
}

export type RecommendationActionType = 'validate' | 'approve' | 'reject'

export interface ActionPayload {
  reason: string
  /** Versión que la persona estaba revisando; Core responde 409 si cambió. */
  version: number
}

export type JobStatus = 'RUNNING' | 'SUCCEEDED' | 'FAILED'

export interface AnalysisJob {
  id: string
  status: JobStatus
  /** Fracción 0–1; null si Core no la informa. */
  progress: number | null
  materials: number
  months: number
}

export interface DemoResult<T> {
  data: T
  isDemo: boolean
}
