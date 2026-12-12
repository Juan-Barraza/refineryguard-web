import { ApiError } from '../../shared/errors/ApiError'
import type { Role } from '../../shared/types/roles'
import { demoStore as recommendations } from '../recommendations/demo'
import { MASTER_MATERIALS, mulberry32, pad } from '../materials/master'
import { ledger } from '../procurement/ledger'
import { supplierByName, MASTER_SUPPLIER_NAMES, WORST_SUPPLIER } from '../suppliers/master'
import { canActOnOrder } from './permissions'
import type {
  BoardColumn,
  BoardItem,
  Milestone,
  OrderEventKind,
  PurchaseOrderBoard,
  PurchaseOrderDetail,
  PurchaseOrderStage,
  PurchaseOrderStatus,
} from './types'

/**
 * DATOS DE DEMOSTRACIÓN del seguimiento de compras. Ilustrativos, no provienen de Core.
 * Solo se usan en modo demo y la pantalla los marca como demo. Eliminar junto con el modo demo.
 *
 * Coherencia con Materiales: toda OC que lista la ficha de un material (órdenes abiertas) sale de
 * `materials/master.ts` con la misma cantidad, unidad, promesa, ETA y estado que aquí.
 * Las tarjetas «Emitida» y «En fabricación» generadas son órdenes de materiales sin tránsito, igual que OC-4520.
 */

const AS_OF = '2026-12-11T06:00:00-05:00'
const TODAY = '2026-12-11'
const PROMISED_PANEL = '2026-12-10'

/* ---------- Fechas civiles ---------- */

function toUtc(iso: string): number {
  const [y, m, d] = iso.split('-').map(Number) as [number, number, number]
  return Date.UTC(y, m - 1, d)
}
function addDays(iso: string, days: number): string {
  const date = new Date(toUtc(iso) + days * 86_400_000)
  return `${date.getUTCFullYear()}-${pad(date.getUTCMonth() + 1, 2)}-${pad(date.getUTCDate(), 2)}`
}
function diffDays(from: string, to: string): number {
  return Math.round((toUtc(to) - toUtc(from)) / 86_400_000)
}

/* ---------- Línea de hitos ---------- */

type Step = 'ISSUED' | 'CONFIRMED' | 'MANUFACTURING' | 'DISPATCH' | 'CUSTOMS' | 'RECEIPT'
const STEP_LABEL: Record<Step, string> = {
  ISSUED: 'Emisión', CONFIRMED: 'Confirmación', MANUFACTURING: 'Fabricación', DISPATCH: 'Despacho', CUSTOMS: 'Aduana', RECEIPT: 'Recepción',
}
const STEP_ORDER: Step[] = ['ISSUED', 'CONFIRMED', 'MANUFACTURING', 'DISPATCH', 'CUSTOMS', 'RECEIPT']
/** Cuántos hitos están hechos según el hito en que está la orden. */
const DONE_BY_STAGE: Record<PurchaseOrderStage, number> = { ISSUED: 1, MANUFACTURING: 2, IN_TRANSIT: 4, TO_RECEIVE: 5 }
const OFFSET_FROM_PROMISE: Record<Step, number> = { ISSUED: -58, CONFIRMED: -56, MANUFACTURING: -38, DISPATCH: -16, CUSTOMS: -6, RECEIPT: 0 }

interface MilestoneInput {
  stage: PurchaseOrderStage
  status: PurchaseOrderStatus
  promisedDate: string
  eta: string | null
  national?: boolean
  /** Hitos hechos; por defecto, los que corresponden al hito de la columna. */
  done?: number
  /** Fechas ya conocidas (hechas o vencidas), por hito. */
  dates?: Partial<Record<Step, string>>
}

function buildMilestones({ stage, status, promisedDate, eta, national, done: doneOverride, dates = {} }: MilestoneInput): Milestone[] {
  const steps = STEP_ORDER.filter((step) => !(national && step === 'CUSTOMS'))
  const done = Math.min(doneOverride ?? DONE_BY_STAGE[stage], steps.length - 1)
  const late = status === 'LATE'
  const finalDate = eta ?? promisedDate
  return steps.map((step, index): Milestone => {
    const base = { key: step, label: STEP_LABEL[step] }
    const planned = dates[step] ?? addDays(promisedDate, OFFSET_FROM_PROMISE[step])
    if (step === 'RECEIPT') return { ...base, state: 'PENDING', date: finalDate, dateKind: 'ETA' }
    if (index < done) return { ...base, state: 'DONE', date: planned, dateKind: 'ACTUAL' }
    if (index === done && (late || status === 'DUE_TODAY')) return { ...base, state: 'OVERDUE', date: late ? planned : TODAY, dateKind: 'DUE' }
    return { ...base, state: 'PENDING', date: planned, dateKind: 'ESTIMATED' }
  })
}

/* ---------- Órdenes ---------- */

interface Order {
  detail: PurchaseOrderDetail
  stage: PurchaseOrderStage
  note: string
  /** Eventos registrados desde la pantalla (solo demo, para «Deshacer»). */
  events: Array<{ kind: OrderEventKind; reason: string }>
}

interface Seed {
  id: string
  stage: PurchaseOrderStage
  status: PurchaseOrderStatus
  supplierName: string
  materialCode: string
  quantity: number
  unit: string
  owner?: string
  note: string
  promisedDate: string
  eta: string | null
  national?: boolean
  done?: number
  dates?: Partial<Record<Step, string>>
  delayCause?: string | null
  coverage?: PurchaseOrderDetail['coverage']
  alternativeRequest?: PurchaseOrderDetail['alternativeRequest']
}

function makeOrder(seed: Seed): Order {
  const effective = seed.eta ?? seed.promisedDate
  const delay = diffDays(seed.promisedDate, effective)
  const detail: PurchaseOrderDetail = {
    id: seed.id,
    supplierName: seed.supplierName,
    materialCode: seed.materialCode,
    quantity: seed.quantity,
    unit: seed.unit,
    owner: seed.owner ?? 'L. Pérez (Compras)',
    status: seed.status,
    delayDays: delay > 0 && (seed.status === 'LATE' || seed.status === 'AT_RISK') ? delay : null,
    delayCause: seed.delayCause ?? null,
    promisedDate: seed.promisedDate,
    revisedEta: seed.eta && seed.eta !== seed.promisedDate ? seed.eta : null,
    milestones: buildMilestones({ stage: seed.stage, status: seed.status, promisedDate: seed.promisedDate, eta: seed.eta, national: seed.national, done: seed.done, dates: seed.dates }),
    coverage: seed.coverage ?? null,
    alternativeRequest: seed.alternativeRequest ?? null,
  }
  return { detail, stage: seed.stage, note: seed.note, events: [] }
}

/** Las ocho tarjetas del diseño (pantalla 08), con los ajustes que pide la coherencia con Materiales. */
function handSeeds(): Seed[] {
  return [
    { id: 'OC-4520', stage: 'ISSUED', status: 'ON_TIME', supplierName: 'Bombas Andinas S.A.S.', materialCode: 'MAT-021', quantity: 2, unit: 'UND', note: 'SLA confirmación 48 h', promisedDate: '2027-02-03', eta: null, dates: { ISSUED: '2026-12-09' } },
    { id: 'OC-4531', stage: 'ISSUED', status: 'DUE_TODAY', supplierName: 'Rodamientos del Caribe', materialCode: 'MAT-047', quantity: 4, unit: 'UND', note: 'Vence hoy 17:00', promisedDate: '2027-01-22', eta: null, dates: { ISSUED: '2026-12-09' } },
    {
      id: 'OC-4471', stage: 'MANUFACTURING', status: 'LATE', supplierName: 'Bombas Andinas S.A.S.', materialCode: 'MAT-021', quantity: 3, unit: 'UND', note: 'Despacho vencido 25 nov',
      promisedDate: PROMISED_PANEL, eta: '2026-12-28', delayCause: 'retraso en fundición', done: 3,
      dates: { ISSUED: '2026-10-14', CONFIRMED: '2026-10-16', MANUFACTURING: '2026-11-02', DISPATCH: '2026-11-25', CUSTOMS: '2026-12-20' },
      coverage: { uncoveredDays: 26, stockOnHand: 0 }, alternativeRequest: { id: 'SOL-1180', status: 'PENDING_APPROVAL' },
    },
    { id: 'OC-4388', stage: 'MANUFACTURING', status: 'ON_TIME', supplierName: 'Valvulería Andina', materialCode: 'MAT-112', quantity: 1, unit: 'UND', note: 'Prueba hidrostática 16 dic', promisedDate: '2027-01-15', eta: null },
    { id: 'OC-4466', stage: 'IN_TRANSIT', status: 'LATE', supplierName: 'Instrumentos SAS', materialCode: 'MAT-078', quantity: 1, unit: 'UND', note: 'Aduana Cartagena', promisedDate: PROMISED_PANEL, eta: '2026-12-22', delayCause: 'retención en aduana' },
    { id: 'OC-4480', stage: 'IN_TRANSIT', status: 'LATE', supplierName: 'Filtración Industrial', materialCode: 'MAT-140', quantity: 2, unit: 'UND', note: 'ETA 12 ene', promisedDate: PROMISED_PANEL, eta: '2027-01-12', delayCause: 'retraso del proveedor', national: true },
    // Tránsito 0 en Materiales (Fase 3): no aparecen en la ficha del material, así que no chocan con ella.
    { id: 'OC-4350', stage: 'TO_RECEIVE', status: 'ARRIVING_TODAY', supplierName: 'Juntas & Sellos', materialCode: 'MAT-090', quantity: 12, unit: 'JGO', note: 'En portería · Bodega 2', promisedDate: TODAY, eta: null, national: true },
    { id: 'OC-4361', stage: 'TO_RECEIVE', status: 'PARTIAL', supplierName: 'Cables del Norte', materialCode: 'MAT-155', quantity: 200, unit: 'M', note: 'Recepción parcial 120 M', promisedDate: TODAY, eta: null, national: true },
  ]
}

/** Nombres del maestro de proveedores (`suppliers/master.ts`), en el mismo orden de siempre. */
const SUPPLIERS = MASTER_SUPPLIER_NAMES
const WORST_SUPPLIER_NAME = WORST_SUPPLIER.name

const HAND_REFS = new Set(['OC-4471', 'OC-4466', 'OC-4480'])

/** Órdenes que lista la ficha de cada material (tránsito > 0): misma cantidad, unidad, promesa, ETA y estado. */
function panelSeeds(): Seed[] {
  return MASTER_MATERIALS.filter((m) => m.inTransitRef && m.inTransit > 0 && !HAND_REFS.has(m.inTransitRef)).map((m, index): Seed => ({
    id: m.inTransitRef!, stage: 'IN_TRANSIT', status: 'LATE', supplierName: SUPPLIERS[index % SUPPLIERS.length]!, materialCode: m.code,
    quantity: m.inTransit, unit: m.unit, note: m.eta ? `ETA ${shortDate(m.eta)}` : 'En tránsito', promisedDate: PROMISED_PANEL, eta: m.eta, delayCause: 'retraso del proveedor', national: index % 3 !== 0,
  }))
}

const SHORT = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic']
function shortDate(iso: string): string {
  const [, m, d] = iso.split('-').map(Number) as [number, number, number]
  return `${d} ${SHORT[m - 1]}`
}

/** Relleno determinista: órdenes de materiales sin tránsito para completar las columnas del diseño. */
function fillerSeeds(): Seed[] {
  const rand = mulberry32(5521)
  const pool = MASTER_MATERIALS.filter((m) => m.inTransit === 0 && !['MAT-021', 'MAT-047', 'MAT-090', 'MAT-112', 'MAT-155'].includes(m.code))
  let n = 0
  const make = (stage: PurchaseOrderStage, statuses: PurchaseOrderStatus[], note: (i: number) => string): Seed[] =>
    statuses.map((status, i) => {
      const material = pool[n % pool.length]!
      const id = `OC-${4600 + n * 7}`
      n += 1
      const quantity = 1 + Math.floor(rand() * 3)
      return {
        id, stage, status, supplierName: SUPPLIERS[(n + i) % SUPPLIERS.length]!, materialCode: material.code, quantity, unit: material.unit,
        note: note(i), promisedDate: addDays(TODAY, 20 + Math.floor(rand() * 50)), eta: null, national: n % 2 === 0,
      }
    })
  return [
    ...make('ISSUED', ['ON_TIME', 'ON_TIME', 'DUE_TODAY'], () => 'SLA confirmación 48 h'),
    ...make('MANUFACTURING', ['ON_TIME', 'AT_RISK', 'ON_TIME', 'ON_TIME', 'AT_RISK', 'ON_TIME'], (i) => (i % 2 ? 'Fabricación en curso' : `Prueba de planta ${17 + i} dic`)),
    ...make('TO_RECEIVE', ['ON_TIME', 'ARRIVING_TODAY', 'ON_TIME', 'ON_TIME', 'ARRIVING_TODAY'], (i) => `En portería · Bodega ${1 + (i % 3)}`),
  ]
}

/** Doce órdenes de las fichas de material que se muestran en «En tránsito» (más las dos del diseño: 14). */
const BOARD_PANEL_COUNT = 12

function buildOrders(): Order[] {
  return [...handSeeds(), ...panelSeeds(), ...fillerSeeds()].map(makeOrder)
}

/* ---------- Conjuntos de prueba ---------- */

const MANY_COUNTS: Record<PurchaseOrderStage, number> = { ISSUED: 120, MANUFACTURING: 248, IN_TRANSIT: 400, TO_RECEIVE: 232 }

function manyItems(stage: PurchaseOrderStage, count: number): BoardItem[] {
  const statuses: PurchaseOrderStatus[] = ['ON_TIME', 'ON_TIME', 'AT_RISK', 'LATE', 'DUE_TODAY']
  return Array.from({ length: count }, (_, i) => {
    const material = MASTER_MATERIALS[(i * 3) % MASTER_MATERIALS.length]!
    return {
      id: `OC-${stage.charCodeAt(0)}${pad(i + 1, 4)}`, status: statuses[i % statuses.length]!, supplierName: SUPPLIERS[i % SUPPLIERS.length]!, supplierId: supplierByName(SUPPLIERS[i % SUPPLIERS.length]!)?.id ?? '',
      materialCode: material.code, quantity: 1 + (i % 9), unit: material.unit, note: `ETA ${shortDate(addDays(TODAY, 3 + (i % 60)))}`,
    }
  })
}

const STAGES: PurchaseOrderStage[] = ['ISSUED', 'MANUFACTURING', 'IN_TRANSIT', 'TO_RECEIVE']

function toItem(order: Order): BoardItem {
  const { detail } = order
  return { id: detail.id, status: detail.status, supplierName: detail.supplierName, supplierId: supplierByName(detail.supplierName)?.id ?? '', materialCode: detail.materialCode, quantity: detail.quantity, unit: detail.unit, note: order.note }
}

let orders = new Map<string, Order>()
let cache: { dataset: string; orders: Map<string, Order> } | null = null

function current(): Map<string, Order> {
  const dataset = recommendations.dataset()
  if (!cache || cache.dataset !== dataset) {
    const built = new Map(buildOrders().map((order) => [order.detail.id, order] as const))
    if (dataset === 'worst') {
      // Proveedor con nombre larguísimo, sin ETA revisada y sin hito de Aduana (orden nacional).
      const worst = built.get('OC-4471')!
      worst.detail.supplierName = WORST_SUPPLIER_NAME
      worst.detail.revisedEta = null
      worst.detail.delayDays = null
      worst.detail.delayCause = null
      worst.detail.milestones = worst.detail.milestones.filter((m) => m.key !== 'CUSTOMS')
    }
    cache = { dataset, orders: built }
  }
  orders = cache.orders
  return orders
}

function clone<T>(value: T): T {
  return JSON.parse(JSON.stringify(value)) as T
}

function board(): PurchaseOrderBoard {
  const dataset = recommendations.dataset()
  const all = [...current().values()]
  const columns: BoardColumn[] = STAGES.map((stage) => {
    if (dataset === 'empty') return { stage, total: 0, items: [] }
    if (dataset === 'one') return { stage, total: stage === 'ISSUED' ? 1 : 0, items: stage === 'ISSUED' ? [toItem(all.find((o) => o.detail.id === 'OC-4520')!)] : [] }
    if (dataset === 'many') return { stage, total: MANY_COUNTS[stage], items: manyItems(stage, MANY_COUNTS[stage]) }
    // Las órdenes que una recepción demo cerró (libro de Abastecimiento) ya no están abiertas.
    const closed = ledger.closedOrders()
    const inStage = all.filter((o) => o.stage === stage && !closed.has(o.detail.id))
    const items = stage === 'IN_TRANSIT'
      ? [...inStage.filter((o) => HAND_REFS.has(o.detail.id)), ...inStage.filter((o) => !HAND_REFS.has(o.detail.id)).slice(0, BOARD_PANEL_COUNT)]
      : inStage
    return { stage, total: items.length, items: items.map(toItem) }
  })
  if (dataset === 'worst') {
    const first = columns[0]!
    first.items.unshift({ id: 'OC-4999', status: 'AT_RISK', supplierName: WORST_SUPPLIER_NAME, supplierId: WORST_SUPPLIER.id, materialCode: 'MAT-100303', quantity: 1_250_000, unit: 'UND', note: 'Confirmación pendiente del proveedor, con requerimiento adicional de certificados de calidad' })
    first.total += 1
  }
  return { columns, asOf: AS_OF, freshness: 'fresh' }
}

/* ---------- Servidor simulado ---------- */

export const purchaseOrdersDemo = {
  reset() {
    cache = null
  },

  board,

  /** Las órdenes que listan las fichas de material. Para la prueba de coherencia. */
  panelOrderIds(): string[] {
    return panelSeeds().map((seed) => seed.id).concat([...HAND_REFS])
  },

  get(id: string): PurchaseOrderDetail {
    const order = current().get(id)
    if (!order) throw new ApiError(404)
    return clone(order.detail)
  },

  /** Registra evidencia, solicita la alternativa o la entrega anticipada. Solo PROCUREMENT y ADIN. */
  act(id: string, kind: OrderEventKind, reason: string, role: Role): PurchaseOrderDetail {
    if (!canActOnOrder(role)) throw new ApiError(403)
    const order = current().get(id)
    if (!order) throw new ApiError(404)
    if (kind === 'alternative') {
      if (order.detail.alternativeRequest) throw new ApiError(409, 'Ya hay una solicitud de alternativa en curso')
      order.detail.alternativeRequest = { id: 'SOL-1181', status: 'PENDING_APPROVAL' }
    }
    order.events.push({ kind, reason })
    return clone(order.detail)
  },

  /** Solo demo: deshace el último evento. */
  undo(id: string): PurchaseOrderDetail {
    const order = current().get(id)
    if (!order) throw new ApiError(404)
    const last = order.events.pop()
    if (last?.kind === 'alternative') {
      const original = handSeeds().find((seed) => seed.id === id)?.alternativeRequest ?? null
      order.detail.alternativeRequest = original
    }
    return clone(order.detail)
  },
}
