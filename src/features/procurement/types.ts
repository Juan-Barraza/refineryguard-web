/**
 * Formas PROVISIONALES de /api/v1/inventory/movements. Salen de la pantalla 11 del diseño; se reemplazan por los
 * tipos generados desde OpenAPI (contracts-v1.0.0). No añadir campos inventados.
 * La interfaz no suma ni recalcula saldos: «antes» y «después» llegan tal cual los entrega Core.
 * Cantidades con signo: la recepción suma, el consumo resta y el ajuste trae el signo del movimiento.
 */

export type MovementType = 'RECEIPT' | 'CONSUMPTION' | 'ADJUSTMENT'

export type DocumentKind = 'PO' | 'WORK_ORDER' | 'ADJUSTMENT'

export interface Movement {
  id: string
  /** Fecha y hora con zona (ISO 8601). */
  at: string
  type: MovementType
  materialCode: string
  description: string
  /** Con signo: +120 recepción, −1 consumo. */
  quantity: number
  unit: string
  /** Stock físico después del movimiento. */
  balanceAfter: number
  document: { kind: DocumentKind; ref: string; partial: boolean }
  recordedBy: string
}

export interface MovementPage {
  items: Movement[]
  total: number
  page: number
  pageSize: number
  asOf: string
  freshness: 'fresh' | 'stale'
}

/** Lo que la persona escribe en el formulario. */
export interface MovementDraft {
  type: MovementType
  materialCode: string
  /** Recepción: orden de compra que se recibe. */
  purchaseOrderId?: string
  /** Consumo: orden de trabajo que lo origina. */
  workOrder?: string
  /** Ajuste: suma o resta. */
  direction?: 'IN' | 'OUT'
  /** Siempre positiva; el signo lo pone el tipo (y la dirección en el ajuste). */
  quantity: number
  /** Observación; en el ajuste es el motivo (obligatorio). */
  note: string
}

export interface BalanceSnapshot {
  onHand: number
  inTransit: number
  position: number
}

export interface MovementPreview {
  unit: string
  /** Bodega donde queda el stock físico. */
  location: string | null
  before: BalanceSnapshot
  after: BalanceSnapshot
  closes: {
    purchaseOrderId: string | null
    recommendation: { id: string; action: string; quantity: number | null } | null
  }
  /** Avisos de Core. Los que traen `blocking` impiden registrar. */
  warnings: Array<{ message: string; blocking: boolean }>
}
