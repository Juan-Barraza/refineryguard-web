import { ApiError } from '../../shared/errors/ApiError'
import type { Role } from '../../shared/types/roles'
import { MASTER_MATERIALS, masterMaterial, mulberry32, pad, type MasterMaterial } from '../materials/master'
import { purchaseOrdersDemo } from '../purchase-orders/demo'
import { demoStore as recommendations } from '../recommendations/demo'
import { canCancelPlan } from './permissions'
import type { CancellationImpact, DeadlineState, PlanCalendar, PlanDetail, PlanKpis, PlanLine, PlanStatus, PlanSummary } from './types'

/**
 * DATOS DE DEMOSTRACIÓN de los planes de mantenimiento D/E. Ilustrativos, no provienen de Core. Solo se usan en
 * modo demo y la pantalla los marca como demo. Eliminar junto con el modo demo.
 *
 * Coherencia: las líneas salen del maestro de materiales (descripción y unidad) y las reservas nunca pasan del stock
 * físico de cada material. Hay 23 planes abiertos y 5 en riesgo, como el dashboard. El resumen (46 / 31 / 9 / 6) cuenta
 * líneas y planificado = reservado + tránsito a tiempo + faltante. La interfaz no calcula nada de esto: aquí es «Core».
 * El estado «En riesgo» lo decide Core con su propia regla (también cuenta un límite de compra vencido); no se deduce de las líneas.
 */

const AS_OF = '2026-12-11T06:00:00-05:00'
const TODAY = '2026-12-11'

/* ---------- Semillas ---------- */

interface LineSeed {
  code: string
  planned: number
  reserved: number
  transit?: number
  late?: boolean
  eta?: string | null
  description?: string
  unit?: string
}

interface PlanSeed {
  id: string
  title: string
  required: string
  limit: string
  lines: LineSeed[]
  /** Core lo marca en riesgo aunque no haya faltante en las líneas. */
  forceAtRisk?: boolean
  impact?: CancellationImpact
}

const kindOf = (id: string): 'D' | 'E' => (id.startsWith('E') ? 'E' : 'D')

/** Los cuatro planes de diciembre del diseño (pantalla 10). */
function handSeeds(): PlanSeed[] {
  return [
    {
      id: 'D-2291', title: 'Parada bomba P-101', required: '2026-12-20', limit: '2026-12-05',
      // MAT-021 y MAT-140 tienen tránsito que llega después del 20 dic: no cuenta como stock.
      lines: [
        { code: 'MAT-021', planned: 3, reserved: 0, transit: 3, late: true, eta: '2026-12-28' },
        { code: 'MAT-033', planned: 1, reserved: 1 },
        { code: 'MAT-140', planned: 2, reserved: 0, transit: 2, late: true, eta: '2027-01-12' },
        { code: 'MAT-005', planned: 4, reserved: 1 },
      ],
    },
    {
      id: 'D-2305', title: 'Sellos P-204', required: '2026-12-15', limit: '2026-12-08',
      lines: [{ code: 'MAT-061', planned: 2, reserved: 2 }, { code: 'MAT-112', planned: 1, reserved: 1 }],
      impact: {
        linkedOrders: [{ id: 'OC-4388', supplierName: 'Valvulería Andina', quantity: 1, unit: 'UND' }],
        releasedReservations: [{ materialCode: 'MAT-061' }, { materialCode: 'MAT-112' }],
        affectedRecommendations: [{ id: 'REC-0144', newAction: 'Sin acción' }],
      },
    },
    {
      id: 'D-2310', title: 'Inspección E-204', required: '2026-12-22', limit: '2026-11-27',
      lines: [{ code: 'MAT-047', planned: 1, reserved: 1 }, { code: 'MAT-155', planned: 40, reserved: 40 }, { code: 'MAT-090', planned: 4, reserved: 4 }],
    },
    {
      id: 'E-0412', title: 'Overhaul K-201', required: '2026-12-28', limit: '2026-12-18',
      lines: [{ code: 'MAT-078', planned: 3, reserved: 2, transit: 1, late: false, eta: '2026-12-22' }, { code: 'MAT-155', planned: 20, reserved: 20 }],
    },
  ]
}

/**
 * Los otros 19 planes (enero a marzo de 2027; sus límites de compra caen en noviembre, enero o febrero, nunca en diciembre).
 * `lines`: R = reservado, T = tránsito a tiempo, S = faltante.
 */
const GENERATED: Array<{ id: string; title: string; required: string; limit: string; lines: string; forceAtRisk?: boolean }> = [
  { id: 'D-2307', title: 'Overhaul compresor K-102', required: '2027-01-14', limit: '2026-11-20', lines: 'RR' },
  { id: 'D-2312', title: 'Parada bomba P-110', required: '2027-01-18', limit: '2026-11-25', lines: 'S' },
  { id: 'D-2318', title: 'Cambio de sellos P-301', required: '2027-01-21', limit: '2027-01-04', lines: 'RRT' },
  { id: 'D-2321', title: 'Inspección H-501', required: '2027-01-26', limit: '2027-01-08', lines: 'RT' },
  { id: 'E-0418', title: 'Calibración instrumentos T-405', required: '2027-01-29', limit: '2026-11-27', lines: 'S' },
  { id: 'D-2326', title: 'Mantenimiento horno H-201', required: '2027-02-02', limit: '2027-01-12', lines: 'RRR' },
  { id: 'D-2329', title: 'Parada intercambiador E-310', required: '2027-02-04', limit: '2027-01-14', lines: 'TT' },
  { id: 'D-2333', title: 'Reemplazo válvulas V-118', required: '2027-02-08', limit: '2027-01-18', lines: 'RR' },
  { id: 'D-2336', title: 'Parada torre C-220', required: '2027-02-10', limit: '2026-11-30', lines: 'S' },
  { id: 'D-2342', title: 'Revisión termopozos', required: '2027-02-12', limit: '2027-01-20', lines: 'RR' },
  { id: 'E-0421', title: 'Overhaul turbina K-202', required: '2027-02-16', limit: '2027-01-22', lines: 'RT' },
  { id: 'D-2347', title: 'Mantenimiento bomba P-204', required: '2027-02-19', limit: '2027-01-26', lines: 'RR' },
  { id: 'D-2351', title: 'Parada tren 2', required: '2027-02-23', limit: '2026-11-23', lines: 'TT', forceAtRisk: true },
  { id: 'D-2355', title: 'Inspección tanques T-12', required: '2027-02-26', limit: '2027-01-29', lines: 'RR' },
  { id: 'E-0425', title: 'Overhaul compresor K-301', required: '2027-03-03', limit: '2027-02-02', lines: 'R' },
  { id: 'D-2360', title: 'Cambio de rodamientos M-204', required: '2027-03-08', limit: '2027-02-05', lines: 'RRR' },
  { id: 'D-2364', title: 'Parada desaladora', required: '2027-03-12', limit: '2027-02-09', lines: 'T' },
  { id: 'D-2368', title: 'Mantenimiento filtros F-310', required: '2027-03-17', limit: '2027-02-12', lines: 'RR' },
  { id: 'E-0429', title: 'Calibración analizadores', required: '2027-03-24', limit: '2027-02-16', lines: 'R' },
]

/** Hechas a mano: las reservas ya comprometidas por los cuatro planes del diseño. */
function reservedByHand(): Map<string, number> {
  const used = new Map<string, number>()
  for (const seed of handSeeds()) for (const line of seed.lines) used.set(line.code, (used.get(line.code) ?? 0) + line.reserved)
  return used
}

function generatedSeeds(): PlanSeed[] {
  const rand = mulberry32(3030)
  const taken = new Set<string>([...reservedByHand().keys(), ...handSeeds().flatMap((seed) => seed.lines.map((line) => line.code))])
  const remaining = new Map<string, number>(MASTER_MATERIALS.map((m) => [m.code, m.stockOnHand]))
  for (const [code, qty] of reservedByHand()) remaining.set(code, (remaining.get(code) ?? 0) - qty)

  const pick = (predicate: (m: MasterMaterial) => boolean, prefer?: string): MasterMaterial => {
    if (prefer) {
      const wanted = masterMaterial(prefer)
      if (wanted && predicate(wanted) && !taken.has(prefer)) { taken.add(prefer); return wanted }
    }
    const pool = MASTER_MATERIALS.filter((m) => !taken.has(m.code) && predicate(m))
    const chosen = pool[Math.floor(rand() * pool.length)]!
    taken.add(chosen.code)
    return chosen
  }

  const preferred: Record<string, string> = { 'D-2307': 'MAT-019', 'D-2342': 'MAT-057' }

  return GENERATED.map((plan): PlanSeed => {
    const lines: LineSeed[] = plan.lines.split('').map((kind, index): LineSeed => {
      if (kind === 'R') {
        const m = pick((candidate) => (remaining.get(candidate.code) ?? 0) > 0, index === 0 ? preferred[plan.id] : undefined)
        const qty = Math.min(remaining.get(m.code) ?? 1, 1 + (index % 2))
        remaining.set(m.code, (remaining.get(m.code) ?? 0) - qty)
        return { code: m.code, planned: qty, reserved: qty }
      }
      if (kind === 'T') {
        const m = pick((candidate) => candidate.inTransit > 0 && candidate.eta != null && candidate.eta < plan.required)
        return { code: m.code, planned: m.inTransit, reserved: 0, transit: m.inTransit, late: false, eta: m.eta }
      }
      const m = pick((candidate) => candidate.stockOnHand === 0 && candidate.inTransit === 0)
      return { code: m.code, planned: 2, reserved: 0 }
    })
    return { id: plan.id, title: plan.title, required: plan.required, limit: plan.limit, lines, forceAtRisk: plan.forceAtRisk }
  })
}

/* ---------- Conjuntos de prueba ---------- */

const WORST_LONG = [
  'Transmisor de presión diferencial con sello remoto de diafragma, rango 0–600 psi, conexión 1/2" NPT, acero inoxidable 316L',
  'Empaquetadura de grafito flexible trenzada con refuerzo de Inconel para válvulas de servicio severo a alta temperatura',
  'Cable de control apantallado 12×1,5 mm² con aislamiento retardante de llama — Ñandú ÁÉÍÓÚ',
  'Rodamiento de rodillos esféricos SKF 22318 E/C3 con agujero cónico y manguito de montaje',
  'Junta espiral con anillo interior y exterior, acero inoxidable 316 con relleno de grafito, clase 300',
  'Sello mecánico de cartucho doble con sistema de barrera presurizada API 682 plan 53B',
  'Termopozo roscado de una pieza fabricado de barra, longitud de inmersión 250 mm, rosca 3/4" NPT',
  'Válvula de control con posicionador inteligente y actuador neumático de simple efecto, 4" clase 300',
  'Filtro coalescedor de repuesto para separación de agua en combustible, elemento de 40 micras',
]

function worstSeeds(): PlanSeed[] {
  const day = '2026-12-17'
  const long: PlanSeed = {
    id: 'D-9001',
    title: 'Parada programada integral de la unidad de destilación atmosférica y de vacío con inspección de hornos, intercambiadores y torres',
    required: day, limit: '2026-11-15',
    lines: WORST_LONG.map((description, index): LineSeed => ({
      code: `MAT-10${pad(300 + index, 4)}`, description, unit: index % 3 === 0 ? 'M' : 'UND',
      planned: 1_250_000 + index, reserved: index % 2 === 0 ? 1_000_000 : 1_250_000 + index,
    })),
  }
  const empty: PlanSeed = { id: 'D-9002', title: 'Plan sin materiales cargados', required: day, limit: '2026-11-16', lines: [] }
  const small: PlanSeed[] = [9003, 9004, 9005, 9006].map((n, i) => ({
    id: `D-${n}`, title: `Inspección menor ${i + 1}`, required: day, limit: `2026-11-${pad(17 + i, 2)}`,
    lines: [{ code: 'MAT-061', planned: 1, reserved: 1 }],
  }))
  return [long, empty, ...small]
}

function manySeeds(): PlanSeed[] {
  const rand = mulberry32(8181)
  const start = Date.UTC(2026, 10, 1)
  return Array.from({ length: 300 }, (_, i): PlanSeed => {
    const offset = Math.floor(rand() * 40) * 4 // 40 días distintos: unos 7–8 planes por día
    const required = new Date(start + (10 + offset) * 86_400_000)
    const toIso = (date: Date) => `${date.getUTCFullYear()}-${pad(date.getUTCMonth() + 1, 2)}-${pad(date.getUTCDate(), 2)}`
    const limit = new Date(required.getTime() - (14 + Math.floor(rand() * 16)) * 86_400_000)
    const material = MASTER_MATERIALS[(i * 7) % MASTER_MATERIALS.length]!
    const qty = material.stockOnHand > 0 ? 1 : 2
    return {
      id: `${i % 5 === 0 ? 'E' : 'D'}-${3000 + i}`, title: `Parada ${material.description}`.slice(0, 40), required: toIso(required), limit: toIso(limit),
      lines: [{ code: material.code, planned: qty, reserved: material.stockOnHand > 0 ? 1 : 0 }],
    }
  })
}

/* ---------- Construcción ---------- */

interface Plan {
  detail: PlanDetail
  impact: CancellationImpact
  forceAtRisk: boolean
  cancelled: boolean
}

function buildLine(seed: LineSeed): PlanLine {
  const material = masterMaterial(seed.code)
  const transit = seed.transit ?? 0
  const onTime = seed.late ? 0 : transit
  return {
    materialCode: seed.code,
    description: seed.description ?? material?.description ?? seed.code,
    unit: seed.unit ?? material?.unit ?? 'UND',
    planned: seed.planned,
    reserved: seed.reserved,
    inTransit: transit,
    transitLate: Boolean(seed.late),
    transitEta: transit > 0 ? seed.eta ?? null : null,
    shortfall: Math.max(0, seed.planned - seed.reserved - onTime),
  }
}

function statusOf(lines: PlanLine[], forceAtRisk: boolean): Exclude<PlanStatus, 'CANCELLED'> {
  if (forceAtRisk || lines.some((line) => line.shortfall > 0)) return 'AT_RISK'
  if (lines.some((line) => line.inTransit > 0 && !line.transitLate)) return 'COVERED_BY_TRANSIT'
  return 'COVERED'
}

function deadlineOf(limit: string, atRisk: boolean): DeadlineState {
  if (limit >= TODAY) return 'UPCOMING'
  return atRisk ? 'OVERDUE' : 'MET'
}

function impactFor(seed: PlanSeed, lines: PlanLine[]): CancellationImpact {
  if (seed.impact) return seed.impact
  return {
    linkedOrders: lines
      .filter((line) => line.inTransit > 0)
      .map((line) => {
        const ref = masterMaterial(line.materialCode)?.inTransitRef
        let supplierName = 'Proveedor por confirmar'
        if (ref) {
          try { supplierName = purchaseOrdersDemo.get(ref).supplierName } catch { /* la orden no está en el tablero */ }
        }
        return { id: ref ?? 'OC en tránsito', supplierName, quantity: line.inTransit, unit: line.unit }
      }),
    releasedReservations: lines.filter((line) => line.reserved > 0).map((line) => ({ materialCode: line.materialCode })),
    affectedRecommendations: [],
  }
}

function buildPlan(seed: PlanSeed): Plan {
  const lines = seed.lines.map(buildLine)
  const status = statusOf(lines, Boolean(seed.forceAtRisk))
  const shortfallLines = lines.filter((line) => line.shortfall > 0)
  const first = shortfallLines[0]
  const detail: PlanDetail = {
    id: seed.id, title: seed.title, kind: kindOf(seed.id), requiredDate: seed.required, purchaseDeadline: seed.limit,
    deadlineState: deadlineOf(seed.limit, status === 'AT_RISK'), status,
    firstShortfall: first ? { materialCode: first.materialCode, quantity: first.shortfall, unit: first.unit } : null,
    shortfallLines: shortfallLines.length,
    lines,
  }
  return { detail, impact: impactFor(seed, lines), forceAtRisk: Boolean(seed.forceAtRisk), cancelled: false }
}

function seedsFor(dataset: string): PlanSeed[] {
  const base = [...handSeeds(), ...generatedSeeds()]
  switch (dataset) {
    case 'empty': return []
    case 'one': return [base[0]!]
    case 'worst': return [...worstSeeds(), ...base]
    case 'many': return manySeeds()
    default: return base
  }
}

let cache: { dataset: string; plans: Map<string, Plan> } | null = null

function current(): Map<string, Plan> {
  const dataset = recommendations.dataset()
  if (!cache || cache.dataset !== dataset) {
    cache = { dataset, plans: new Map(seedsFor(dataset).map((seed) => [seed.id, buildPlan(seed)] as const)) }
  }
  return cache.plans
}

function clone<T>(value: T): T {
  return JSON.parse(JSON.stringify(value)) as T
}

function toSummary(plan: Plan): PlanSummary {
  const { lines: _lines, ...summary } = plan.detail
  return { ...summary, status: plan.cancelled ? 'CANCELLED' : plan.detail.status }
}

function toDetail(plan: Plan): PlanDetail {
  return { ...plan.detail, status: plan.cancelled ? 'CANCELLED' : plan.detail.status }
}

/** Resumen del servidor simulado: líneas por clase, sin contar los planes cancelados. */
function kpis(): PlanKpis {
  const totals: PlanKpis = { planned: 0, reserved: 0, transitOnTime: 0, shortfall: 0 }
  for (const plan of current().values()) {
    if (plan.cancelled) continue
    for (const line of plan.detail.lines) {
      totals.planned += 1
      if (line.shortfall > 0) totals.shortfall += 1
      else if (line.inTransit > 0 && !line.transitLate) totals.transitOnTime += 1
      else totals.reserved += 1
    }
  }
  return totals
}

/* ---------- Servidor simulado ---------- */

export const maintenanceDemo = {
  reset() {
    cache = null
  },

  today: TODAY,

  /** Planes que tienen su fecha requerida o su límite de compra dentro del rango, con el resumen de toda la cartera. */
  calendar(from: string, to: string): PlanCalendar {
    const inRange = (date: string) => date >= from && date <= to
    const plans = [...current().values()]
      .filter((plan) => inRange(plan.detail.requiredDate) || inRange(plan.detail.purchaseDeadline))
      .map(toSummary)
      .sort((a, b) => a.requiredDate.localeCompare(b.requiredDate) || a.id.localeCompare(b.id))
    return { kpis: kpis(), plans, asOf: AS_OF, freshness: 'fresh' }
  },

  get(id: string): PlanDetail {
    const plan = current().get(id)
    if (!plan) throw new ApiError(404)
    return clone(toDetail(plan))
  },

  impact(id: string): CancellationImpact {
    const plan = current().get(id)
    if (!plan) throw new ApiError(404)
    return clone(plan.impact)
  },

  /** Solo MAINTENANCE y ADIN. Motivo obligatorio; un plan ya cancelado responde 409. */
  cancel(id: string, reason: string, role: Role): PlanDetail {
    if (!canCancelPlan(role)) throw new ApiError(403)
    const plan = current().get(id)
    if (!plan) throw new ApiError(404)
    if (!reason.trim()) throw new ApiError(422, 'Escribe el motivo.', { fields: { reason: 'El motivo es obligatorio.' } })
    if (plan.cancelled) throw new ApiError(409, 'El plan ya estaba cancelado')
    plan.cancelled = true
    return clone(toDetail(plan))
  },

  /** Solo demo: restaura el plan cancelado. */
  undo(id: string): PlanDetail {
    const plan = current().get(id)
    if (!plan) throw new ApiError(404)
    plan.cancelled = false
    return clone(toDetail(plan))
  },

  /** Para las pruebas de coherencia. */
  all(): PlanDetail[] {
    return [...current().values()].map((plan) => clone(toDetail(plan)))
  },
}
