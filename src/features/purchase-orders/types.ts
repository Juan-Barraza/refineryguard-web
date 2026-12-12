/**
 * Formas PROVISIONALES de /api/v1/purchase-orders. Salen de lo que muestra la pantalla 08 del diseño;
 * se reemplazan por los tipos generados desde OpenAPI (contracts-v1.0.0). No añadir campos inventados.
 * La interfaz no calcula retrasos ni cobertura: `delayDays` y `coverage` los entrega Core.
 * Fechas civiles: ISO "YYYY-MM-DD". Timestamps: ISO con zona.
 */

export type PurchaseOrderStatus = 'CANCELLED' | 'RECEIVED' | 'ON_TIME' | 'DUE_TODAY' | 'LATE' | 'AT_RISK' | 'ARRIVING_TODAY' | 'PARTIAL'
export type PurchaseOrderStage = 'ISSUED' | 'MANUFACTURING' | 'IN_TRANSIT' | 'TO_RECEIVE'
export type MilestoneState = 'DONE' | 'OVERDUE' | 'PENDING' | 'SKIPPED'
/** Qué significa la fecha del hito: hecha, vencida, estimada o ETA final. */
export type MilestoneDateKind = 'ACTUAL' | 'DUE' | 'ESTIMATED' | 'ETA'

export interface Milestone {
  key: string
  label: string
  state: MilestoneState
  date: string | null
  dateKind: MilestoneDateKind
}

export interface PurchaseOrderDetail {
  core?: import('../../shared/api/catalog').Order
  id: string
  supplierName: string
  materialCode: string
  quantity: number
  unit: string
  /** "L. Pérez (Compras)". */
  owner: string
  status: PurchaseOrderStatus
  /** Días de retraso frente a la promesa; null = sin retraso. */
  delayDays: number | null
  delayCause: string | null
  promisedDate: string
  /** null = el proveedor no ha revisado la fecha. */
  revisedEta: string | null
  /** Solo los hitos que aplican (una orden nacional no trae Aduana). */
  milestones: Milestone[]
  /** Solo si el stock se agota antes de la recepción. */
  coverage: { uncoveredDays: number; stockOnHand: number } | null
  /** Solicitud de alternativa homologada en curso. */
  alternativeRequest: { id: string; status: 'PENDING_APPROVAL' | 'APPROVED' | 'REJECTED' } | null
}

export interface BoardItem {
  id: string
  status: PurchaseOrderStatus
  supplierName: string
  /** Id del proveedor (PROVISIONAL: se pregunta a Core). Filtra la Lista desde Proveedores. */
  supplierId: string
  materialCode: string
  quantity: number
  unit: string
  /** Texto corto de la tarjeta: SLA, aduana, fecha. */
  note: string
}

export interface BoardColumn {
  stage: PurchaseOrderStage
  /** Total de la columna; puede ser mayor que `items.length`. */
  total: number
  items: BoardItem[]
}

export interface PurchaseOrderBoard {
  columns: BoardColumn[]
  asOf: string
  freshness: 'fresh' | 'stale'
}

export type OrderEventKind = 'evidence' | 'alternative' | 'expedite'

export interface OrderEventPayload {
  kind: OrderEventKind
  reason: string
}
