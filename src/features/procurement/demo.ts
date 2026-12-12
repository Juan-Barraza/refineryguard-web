import { ApiError } from '../../shared/errors/ApiError'
import type { Role } from '../../shared/types/roles'
import { MASTER_MATERIALS, mulberry32, pad } from '../materials/master'
import { materialsDemo } from '../materials/demo'
import { purchaseOrdersDemo } from '../purchase-orders/demo'
import type { BoardItem } from '../purchase-orders/types'
import { demoStore as recommendations } from '../recommendations/demo'
import { ledger, type LedgerEntry } from './ledger'
import { formatMovementQuantity } from './format'
import { canRegisterMovement } from './permissions'
import type { Movement, MovementDraft, MovementPage, MovementPreview } from './types'

/**
 * DATOS DE DEMOSTRACIÓN de Abastecimiento. Ilustrativos, no provienen de Core. Solo se usan en modo demo y la
 * pantalla los marca como demo. Eliminar junto con el modo demo y `ledger.ts`.
 *
 * Aquí vive el «Core simulado»: la vista previa y el registro calculan el saldo, la UI solo lo muestra.
 * Lo que se registra va al libro de ajustes (`ledger.ts`): Materiales lo suma al stock y el tablero de compras
 * quita las órdenes cerradas. Los cuatro movimientos del diseño coinciden con el maestro (el saldo es el stock actual).
 */

const AS_OF = '2026-12-11T06:00:00-05:00'
const BASE_MINUTES = 11 * 60 + 5
/** Recibido antes de abrir la pantalla, no por el libro: OC-4361 llegó parcial (120 de 200 M). */
const ALREADY_RECEIVED: Record<string, number> = { 'OC-4361': 120 }

/* ---------- Movimientos ---------- */

const HAND_MOVEMENTS: Movement[] = [
  { id: 'MOV-0412', at: '2026-12-11T10:42:00-05:00', type: 'CONSUMPTION', materialCode: 'MAT-005', description: 'Empaquetadura espiral 6"', quantity: -1, unit: 'UND', balanceAfter: 1, document: { kind: 'WORK_ORDER', ref: 'OT-55990', partial: false }, recordedBy: 'C. Mena' },
  { id: 'MOV-0411', at: '2026-12-11T08:15:00-05:00', type: 'RECEIPT', materialCode: 'MAT-155', description: 'Cable instrumentación', quantity: 120, unit: 'M', balanceAfter: 120, document: { kind: 'PO', ref: 'OC-4361', partial: true }, recordedBy: 'C. Mena' },
  { id: 'MOV-0410', at: '2026-12-10T16:03:00-05:00', type: 'CONSUMPTION', materialCode: 'MAT-061', description: 'Acople flexible', quantity: -1, unit: 'UND', balanceAfter: 4, document: { kind: 'WORK_ORDER', ref: 'OT-55941', partial: false }, recordedBy: 'D. Ortiz' },
  { id: 'MOV-0409', at: '2026-12-09T11:27:00-05:00', type: 'RECEIPT', materialCode: 'MAT-078', description: 'Transmisor de presión', quantity: 1, unit: 'UND', balanceAfter: 2, document: { kind: 'PO', ref: 'OC-4377', partial: false }, recordedBy: 'D. Ortiz' },
]

const OPERATORS = ['C. Mena', 'D. Ortiz', 'M. Rojas', 'L. Vargas']

function dayStamp(daysBack: number, minuteOfDay: number): string {
  const base = Date.UTC(2026, 11, 8) - daysBack * 86_400_000
  const date = new Date(base)
  return `${date.getUTCFullYear()}-${pad(date.getUTCMonth() + 1, 2)}-${pad(date.getUTCDate(), 2)}T${pad(Math.floor(minuteOfDay / 60), 2)}:${pad(minuteOfDay % 60, 2)}:00-05:00`
}

/** Movimientos anteriores, generados con semilla fija. Más recientes primero. */
function generated(count: number, startId = 408): Movement[] {
  const rand = mulberry32(8811)
  const pool = MASTER_MATERIALS.filter((material) => material.stockOnHand > 0)
  return Array.from({ length: count }, (_, index): Movement => {
    const material = pool[Math.floor(rand() * pool.length)]!
    const isReceipt = rand() < 0.4
    const quantity = 1 + Math.floor(rand() * 3)
    return {
      id: `MOV-${pad(startId - index, 4)}`,
      at: dayStamp(Math.floor(index / 3), 8 * 60 + Math.floor(rand() * 9 * 60)),
      type: isReceipt ? 'RECEIPT' : 'CONSUMPTION',
      materialCode: material.code,
      description: material.description,
      quantity: isReceipt ? quantity : -quantity,
      unit: material.unit,
      balanceAfter: material.stockOnHand + Math.floor(rand() * 4),
      document: isReceipt
        ? { kind: 'PO', ref: `OC-${4200 + Math.floor(rand() * 90)}`, partial: false }
        : { kind: 'WORK_ORDER', ref: `OT-${55800 + Math.floor(rand() * 140)}`, partial: false },
      recordedBy: OPERATORS[Math.floor(rand() * OPERATORS.length)]!,
    }
  })
}

const WORST_MOVEMENT: Movement = {
  id: 'MOV-9999', at: '2026-12-11T11:02:00-05:00', type: 'RECEIPT', materialCode: 'MAT-100301',
  description: 'Cable de potencia armado 3×4/0 AWG, 15 kV, aislamiento XLPE con chaqueta de PVC — Ñandú Ñaño ÁÉÍÓÚ',
  quantity: 1_250_000, unit: 'M', balanceAfter: 1_262_500,
  document: { kind: 'PO', ref: 'OC-4361-PARCIAL-REV-2-ADENDA-0007', partial: true }, recordedBy: 'Carlos Alberto Mena Villalobos de la Torre',
}

function fromLedger(entry: LedgerEntry): Movement {
  return {
    id: entry.id, at: entry.at, type: entry.type, materialCode: entry.materialCode, description: entry.description,
    quantity: entry.quantity, unit: entry.unit, balanceAfter: entry.balanceAfter, document: entry.document, recordedBy: entry.recordedBy,
  }
}

function baseMovements(): Movement[] {
  switch (recommendations.dataset()) {
    case 'empty': return []
    case 'one': return HAND_MOVEMENTS.slice(0, 1)
    case 'many': return generated(1000, 1500)
    case 'worst': return [WORST_MOVEMENT, ...HAND_MOVEMENTS, ...generated(26)]
    default: return [...HAND_MOVEMENTS, ...generated(26)]
  }
}

/* ---------- Vista previa y registro (el «Core» simulado) ---------- */

function shortName(name: string): string {
  const parts = name.trim().split(/\s+/)
  if (parts.length < 2) return name
  return `${parts[0]![0]!.toUpperCase()}. ${parts[parts.length - 1]}`
}

function openOrdersFor(code: string): BoardItem[] {
  return purchaseOrdersDemo
    .board()
    .columns.filter((column) => column.stage === 'IN_TRANSIT' || column.stage === 'TO_RECEIVE')
    .flatMap((column) => column.items)
    .filter((item) => item.materialCode === code)
    .map((item) => ({
      ...item,
      quantity: item.quantity - (ALREADY_RECEIVED[item.id] ?? 0) - ledger.receivedFor(item.id),
    }))
    .filter((item) => item.quantity > 0)
}

function locationFor(code: string, order: BoardItem | undefined): string {
  const fromNote = order ? /Bodega\s+(\d)/.exec(order.note) : null
  if (fromNote) return `Bodega ${fromNote[1]}`
  let sum = 0
  for (const char of code) sum += char.charCodeAt(0)
  return `Bodega ${1 + (sum % 3)}`
}

interface Computation {
  preview: MovementPreview
  signed: number
  transitDelta: number
  order: BoardItem | undefined
  closesOrder: string | null
  partial: boolean
}

function fieldError(fields: Record<string, string>): ApiError {
  return new ApiError(422, 'Revisa los campos marcados', { fields })
}

function compute(draft: MovementDraft): Computation {
  if (!(draft.quantity > 0)) throw fieldError({ quantity: 'Escribe una cantidad mayor que cero' })
  const material = materialsDemo.get(draft.materialCode)
  const before = { onHand: material.stockOnHand, inTransit: material.inTransit, position: material.position }

  let signed = draft.quantity
  let transitDelta = 0
  let order: BoardItem | undefined
  let closesOrder: string | null = null
  let partial = false

  if (draft.type === 'RECEIPT') {
    order = openOrdersFor(draft.materialCode).find((item) => item.id === draft.purchaseOrderId)
    if (!order) throw fieldError({ purchaseOrderId: 'Elige una orden por recibir de este material' })
    if (material.inTransitRef === order.id) transitDelta = -Math.min(draft.quantity, material.inTransit)
    if (draft.quantity > order.quantity) throw fieldError({ quantity: 'La cantidad supera el pendiente de la orden.' })
    if (draft.quantity === order.quantity) closesOrder = order.id
    else partial = true
  } else if (draft.type === 'CONSUMPTION') {
    signed = -draft.quantity
  } else {
    signed = draft.direction === 'OUT' ? -draft.quantity : draft.quantity
  }

  const after = { onHand: before.onHand + signed, inTransit: before.inTransit + transitDelta, position: before.position + signed + transitDelta }
  const warnings: MovementPreview['warnings'] = []
  if (after.onHand < 0) {
    warnings.push({ message: `La cantidad supera el stock físico (${formatMovementQuantity(before.onHand, material.unit)}). No se puede registrar.`, blocking: true })
  }
  return {
    signed, transitDelta, order, closesOrder, partial,
    preview: { unit: material.unit, location: locationFor(draft.materialCode, order), before, after, closes: { purchaseOrderId: closesOrder, recommendation: null }, warnings },
  }
}

function clockStamp(): string {
  const minutes = BASE_MINUTES + ledger.count()
  return `2026-12-11T${pad(Math.floor(minutes / 60), 2)}:${pad(minutes % 60, 2)}:00-05:00`
}

/* ---------- Servidor simulado ---------- */

export const procurementDemo = {
  reset() {
    ledger.reset()
  },

  list(page: number, pageSize: number): MovementPage {
    const all = [...ledger.all().map(fromLedger), ...baseMovements()]
    const start = (page - 1) * pageSize
    return { items: all.slice(start, start + pageSize), total: all.length, page, pageSize, asOf: AS_OF, freshness: 'fresh' }
  },

  preview(draft: MovementDraft): MovementPreview {
    return compute(draft).preview
  },

  /** Solo WAREHOUSE. Valida como Core: 403, 404, 422 (campos) y 409 si el saldo no alcanza. */
  register(draft: MovementDraft, role: Role, userName: string, evidence: { name: string; size: number } | null): Movement {
    if (!canRegisterMovement(role)) throw new ApiError(403)
    if (draft.type === 'CONSUMPTION' && !draft.workOrder?.trim()) throw fieldError({ workOrder: 'Escribe la orden de trabajo' })
    if (draft.type === 'ADJUSTMENT') {
      if (!draft.direction) throw fieldError({ direction: 'Elige si suma o resta' })
      if (!draft.note.trim()) throw fieldError({ note: 'El motivo del ajuste es obligatorio' })
    }
    const result = compute(draft)
    const blocking = result.preview.warnings.find((warning) => warning.blocking)
    if (blocking) throw new ApiError(409, 'El saldo cambió', { message: blocking.message })

    const material = materialsDemo.get(draft.materialCode)
    const document: Movement['document'] =
      draft.type === 'RECEIPT' ? { kind: 'PO', ref: draft.purchaseOrderId!, partial: result.partial }
      : draft.type === 'CONSUMPTION' ? { kind: 'WORK_ORDER', ref: draft.workOrder!.trim(), partial: false }
      : { kind: 'ADJUSTMENT', ref: 'Ajuste', partial: false }
    const entry: LedgerEntry = {
      id: ledger.nextId(), at: clockStamp(), type: draft.type, materialCode: draft.materialCode, description: material.description,
      unit: material.unit, quantity: result.signed, balanceAfter: result.preview.after.onHand, transitDelta: result.transitDelta,
      document, closesOrder: result.closesOrder, recordedBy: shortName(userName), note: draft.note.trim(), evidence,
    }
    ledger.add(entry)
    return fromLedger(entry)
  },

  /** Solo demo: deshace un movimiento registrado desde la pantalla. */
  undo(id: string): void {
    ledger.remove(id)
  },

  /** Órdenes por recibir o en tránsito de un material (para la prueba de coherencia). */
  openOrdersFor,
}
