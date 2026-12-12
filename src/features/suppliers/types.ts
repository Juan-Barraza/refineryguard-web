/**
 * Formas PROVISIONALES de /api/v1/suppliers. Salen de lo que muestra la pantalla 09 del diseño;
 * se reemplazan por los tipos generados desde OpenAPI (contracts-v1.0.0). No añadir campos inventados.
 * La interfaz no calcula nada: el resumen, el riesgo, el OTIF, la brecha de plazos y las OC abiertas
 * los entrega Core; el color sale del nivel de riesgo que llega en el DTO.
 * Periodos mensuales: "YYYY-MM".
 */
import type { RiskLevel } from '../../shared/types/domain'

export interface OtifPoint {
  period: string
  /** Fracción 0–1; null = sin entregas ese mes. */
  otif: number | null
}

export interface SupplierCard {
  id: string
  name: string
  city: string
  homologated: boolean
  risk: RiskLevel
  /** OTIF de los últimos 6 meses (fracción 0–1); null = sin entregas. */
  otif: number | null
  otifTrend: OtifPoint[]
  promisedLeadDays: number | null
  actualLeadDays: number | null
  openOrders: number
  materialCodes: string[]
}

export interface SupplierSummary {
  activeCount: number
  /** Fracción 0–1; null = sin entregas. */
  otifAvg: number | null
  /** Días reales menos prometidos (promedio); null = sin dato. */
  leadTimeGapDays: number | null
  withAlternative: number
  total: number
}

export interface SupplierPage {
  summary: SupplierSummary
  items: SupplierCard[]
  total: number
  page: number
  pageSize: number
  asOf: string
  freshness: 'fresh' | 'stale'
}
