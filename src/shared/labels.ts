import type { ActionType, RecommendationStatus, RiskLevel } from './types/domain'

export const ACTION_LABEL: Record<ActionType, string> = {
  BUY: 'Comprar',
  EXPEDITE: 'Acelerar',
  REVIEW_POLICY: 'Revisar política',
  REVIEW_PLAN: 'Revisar plan',
  NONE: 'Sin acción',
}

/** Icono + texto además del color, para no depender solo del color. */
export const RISK_META: Record<RiskLevel, { label: string; icon: string }> = {
  critical: { label: 'Crítico', icon: '▲' },
  high: { label: 'Alto', icon: '◆' },
  medium: { label: 'Medio', icon: '●' },
  low: { label: 'Bajo', icon: '○' },
}

export const STATUS_LABEL: Record<RecommendationStatus, string> = {
  PENDING_VALIDATION: 'Pendiente validación',
  VALIDATED: 'Validada',
  IN_REVIEW: 'En revisión',
  APPROVED: 'Aprobada',
  REJECTED: 'Rechazada',
  CLOSED: 'Cerrada',
}

export const ORDER_STATUS_LABEL = {
  LATE: 'Retrasada',
  ON_TIME: 'A tiempo',
  PENDING_APPROVAL: 'Por aprobar',
} as const

export const PO_STATUS_LABEL = {
  RECEIVED: 'Recibida', CANCELLED: 'Cancelada',
  ON_TIME: 'A tiempo',
  DUE_TODAY: 'Vence hoy',
  LATE: 'Retrasada',
  AT_RISK: 'En riesgo',
  ARRIVING_TODAY: 'Hoy',
  PARTIAL: 'Parcial',
} as const

export const PO_STAGE_LABEL = {
  ISSUED: 'Emitida',
  MANUFACTURING: 'En fabricación',
  IN_TRANSIT: 'En tránsito',
  TO_RECEIVE: 'Por recibir',
} as const

export const COST_SCENARIO_LABEL = {
  BASE: 'Base',
  HIGH: 'Costos altos',
  LOW: 'Costos bajos',
} as const

export const SORT_LABEL = {
  risk: 'riesgo',
  code: 'código',
  stock: 'stock físico',
  suggestion: 'compra sugerida',
} as const

/** Tipo de movimiento de bodega, con su icono (además del color). */
export const MOVEMENT_TYPE_LABEL = {
  RECEIPT: { label: 'Recepción', icon: '↓' },
  CONSUMPTION: { label: 'Consumo', icon: '↑' },
  ADJUSTMENT: { label: 'Ajuste', icon: '⇄' },
} as const

export const PLAN_STATUS_LABEL = {
  EXECUTED: 'Ejecutado',
  COVERED: 'Cubierto',
  COVERED_BY_TRANSIT: 'Cubierto con tránsito',
  AT_RISK: 'En riesgo',
  CANCELLED: 'Cancelado',
} as const
