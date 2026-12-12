import { ApiError } from '../../shared/errors/ApiError'
import type { MaterialClass, RiskLevel } from '../../shared/types/domain'
import { ledger } from '../procurement/ledger'
import { demoStore as recommendations } from '../recommendations/demo'
import type { RecommendationDetail } from '../recommendations/types'
import { masterMaterial, mulberry32, pad } from './master'
import type {
  DemandPoint,
  ForecastPoint,
  LeadTime,
  MaterialDetail,
  MaterialListItem,
  MaterialPage,
  MaterialQuery,
  OpenOrder,
} from './types'

/**
 * DATOS DE DEMOSTRACIÓN del catálogo. Ilustrativos, no provienen de Core. Solo se usan en modo demo y la
 * pantalla los marca como demo. Eliminar junto con `master.ts` cuando el modo demo ya no haga falta.
 *
 * El catálogo se arma desde las recomendaciones demo del mismo conjunto de datos: así código, descripción,
 * clase, unidad, existencias, sugerencia y riesgo salen de una sola fuente y coinciden en las dos pantallas.
 * La interfaz sigue sin calcular nada: lo que aquí se fija es lo que «entrega Core».
 */

const AS_OF = '2026-12-11T06:00:00-05:00'
const RISK_RANK: Record<RiskLevel, number> = { critical: 0, high: 1, medium: 2, low: 3 }
/** Desempate de la regla del brief: B antes que A, luego C, D, E. */
const CLASS_RANK: Record<MaterialClass, number> = { B: 0, A: 1, C: 2, D: 3, E: 4 }

type Profile = 'normal' | 'new' | 'zero'

interface Entry {
  item: MaterialListItem
  rec: RecommendationDetail | null
  profile: Profile
}

/** Materiales del conjunto «Peor caso» que no tienen recomendación: sin historia, demanda cero y cantidades enormes. */
const WORST_ONLY: Array<{ item: MaterialListItem; profile: Profile }> = [
  {
    profile: 'normal',
    item: {
      code: 'MAT-100301',
      description: 'Cable de potencia armado 3×4/0 AWG, 15 kV, aislamiento XLPE con chaqueta de PVC — Ñandú Ñaño ÁÉÍÓÚ',
      materialClass: 'A', unit: 'M', stockOnHand: 12_500, inTransit: 1_250_000, position: 1_262_500,
      policy: { pp: 15_000, sm: 6_000 }, suggestion: { action: 'NONE', quantity: 0, planRef: null }, risk: 'low',
    },
  },
  {
    profile: 'new',
    item: {
      code: 'MAT-100302', description: 'Jo', materialClass: 'C', unit: 'UND', stockOnHand: 0, inTransit: 0, position: 0,
      policy: { pp: 1, sm: 1 }, suggestion: null, risk: 'low',
    },
  },
  {
    profile: 'zero',
    item: {
      code: 'MAT-100303', description: 'SKF-NU2315-ECP-C3-HA3-ZZ-VA301-1234567890', materialClass: 'A', unit: 'UND', stockOnHand: 3, inTransit: 0, position: 3,
      policy: { pp: 2, sm: 1 }, suggestion: { action: 'NONE', quantity: 0, planRef: null }, risk: 'low',
    },
  },
]

function itemFromRecommendation(rec: RecommendationDetail): MaterialListItem {
  const { evidence } = rec
  const material = masterMaterial(rec.materialCode)
  return {
    code: rec.materialCode,
    description: rec.description,
    materialClass: rec.materialClass,
    unit: rec.unit,
    stockOnHand: evidence.stockOnHand ?? 0,
    inTransit: evidence.inTransit ?? 0,
    position: evidence.position ?? 0,
    policy: evidence.policy && evidence.policy.pp != null && evidence.policy.sm != null ? { pp: evidence.policy.pp, sm: evidence.policy.sm } : null,
    suggestion: { action: rec.action, quantity: rec.quantity, planRef: material?.planRef ?? null },
    risk: rec.risk,
  }
}

/** Suma lo que Bodega registró desde Abastecimiento (libro demo): stock físico y tránsito; la posición sigue a ambos. */
function withLedger(item: MaterialListItem): MaterialListItem {
  const delta = ledger.deltaFor(item.code)
  if (delta.stock === 0 && delta.transit === 0) return item
  return {
    ...item,
    stockOnHand: item.stockOnHand + delta.stock,
    inTransit: item.inTransit + delta.transit,
    position: item.position + delta.stock + delta.transit,
  }
}

function catalog(): Entry[] {
  const entries: Entry[] = recommendations.all().map((rec) => ({ item: withLedger(itemFromRecommendation(rec)), rec, profile: 'normal' as Profile }))
  if (recommendations.dataset() === 'worst') {
    entries.unshift(...WORST_ONLY.map(({ item, profile }) => ({ item: withLedger(item), rec: null, profile })))
  }
  return entries
}

function normalize(text: string) {
  return text.normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase()
}

function compare(sort: MaterialQuery['sort']) {
  const byCode = (a: MaterialListItem, b: MaterialListItem) => a.code.localeCompare(b.code)
  switch (sort) {
    case 'code': return byCode
    case 'stock': return (a: MaterialListItem, b: MaterialListItem) => a.stockOnHand - b.stockOnHand || byCode(a, b)
    case 'suggestion':
      return (a: MaterialListItem, b: MaterialListItem) =>
        (b.suggestion?.quantity ?? -1) - (a.suggestion?.quantity ?? -1) || byCode(a, b)
    default:
      return (a: MaterialListItem, b: MaterialListItem) =>
        RISK_RANK[a.risk] - RISK_RANK[b.risk] || CLASS_RANK[a.materialClass] - CLASS_RANK[b.materialClass] || byCode(a, b)
  }
}

function filtered(query: MaterialQuery): MaterialListItem[] {
  const needle = query.q ? normalize(query.q.trim()) : ''
  return catalog()
    .map((entry) => entry.item)
    .filter((item) => !query.materialClass || item.materialClass === query.materialClass)
    .filter((item) => !needle || normalize(`${item.code} ${item.description}`).includes(needle))
    .sort(compare(query.sort))
}

/* ---------- Detalle ---------- */

const MONTHS_HISTORY = Array.from({ length: 24 }, (_, i) => `${2025 + Math.floor(i / 12)}-${pad((i % 12) + 1, 2)}`)
const MONTHS_FORECAST = Array.from({ length: 12 }, (_, i) => `2027-${pad(i + 1, 2)}`)

/** Los datos de la pantalla 06 (MAT-021), escritos a mano. */
const MAT021_CONSUMPTION = [1, 2, 0, 1, 2, 1, 3, 1, 0, 2, 1, 2, 2, 1, 0, 3, 1, 1, 2, 0, 2, 1, 3, 1]
const MAT021_DEMAND = [1, 2, 1, 1, 2, 1, 2, 2, 1, 2, 1, 2, 2, 1, 1, 2, 2, 1, 1, 2, 2, 2, 1, 1]
const MAT021_P50 = [1.6, 1.6, 1.5, 1.5, 1.5, 1.5, 1.6, 1.6, 1.5, 1.4, 1.5, 1.6]
const MAT021_P10 = [0.8, 0.6, 0.6, 0.5, 0.5, 0.5, 0.5, 0.4, 0.4, 0.4, 0.4, 0.4]
const MAT021_P90 = [2.0, 2.3, 2.4, 2.5, 2.6, 2.7, 2.8, 3.0, 3.1, 3.2, 3.4, 3.4]

function hash(text: string) {
  let h = 2166136261
  for (const char of text) h = Math.imul(h ^ char.charCodeAt(0), 16777619)
  return h >>> 0
}

function seriesFor(code: string, level: number): { demand: DemandPoint[]; forecast: ForecastPoint[] } {
  const rand = mulberry32(hash(code))
  const round1 = (n: number) => Math.round(n * 10) / 10
  const demand = MONTHS_HISTORY.map((period) => ({
    period,
    consumption: Math.max(0, Math.round(level + (rand() - 0.5) * 2.4)),
    demand: Math.max(0, Math.round(level + (rand() - 0.5) * 1.2)),
  }))
  const forecast = MONTHS_FORECAST.map((period, i) => {
    const p50 = round1(Math.max(0, level + (rand() - 0.5) * 0.3))
    return { period, p10: round1(p50 * 0.5), p50, p90: round1(p50 * (1.5 + i * 0.07) + 0.4) }
  })
  return { demand, forecast }
}

function leadTimeFor(code: string): LeadTime {
  const rand = mulberry32(hash(`${code}:lt`))
  const promisedDays = 30 + Math.floor(rand() * 30)
  return {
    promisedDays,
    avgDays: Math.round(promisedDays * (1.1 + rand() * 0.3)),
    p90Days: Math.round(promisedDays * (1.4 + rand() * 0.4)),
    sample: 4 + Math.floor(rand() * 9),
  }
}

function ordersFor(entry: Entry, ref: string | null, eta: string | null): OpenOrder[] {
  const { item, rec } = entry
  const orders: OpenOrder[] = []
  if (ref && item.inTransit > 0) {
    orders.push({ id: ref, kind: 'PO', quantity: item.inTransit, unit: item.unit, promisedDate: '2026-12-10', eta: eta ?? undefined, status: 'LATE' })
  }
  if (rec && rec.action === 'BUY' && rec.quantity) {
    orders.push({ id: `SOL-${1100 + (hash(item.code) % 90)}`, kind: 'REQUEST', quantity: rec.quantity, unit: item.unit, note: 'Solicitud de compra', status: 'PENDING_APPROVAL' })
  }
  return orders
}

function stockoutSince(item: MaterialListItem): string | null {
  if (item.stockOnHand > 0) return null
  return `2026-12-${pad(2 + (hash(item.code) % 8), 2)}`
}

function detailFor(entry: Entry): MaterialDetail {
  const { item, rec, profile } = entry
  const { policy: reference, ...base } = item
  const isActive = Boolean(rec && rec.action !== 'NONE' && rec.status !== 'CLOSED' && rec.status !== 'REJECTED')
  const proposed =
    item.code === 'MAT-021' ? { pp: 3, sm: 2 }
    : reference && rec?.action === 'REVIEW_POLICY' ? { pp: reference.pp + 1, sm: reference.sm + 1 }
    : null

  const common = {
    ...base,
    stockoutSince: item.code === 'MAT-021' ? '2026-12-02' : stockoutSince(item),
    inTransitRef: rec?.evidence.inTransitRef ?? null,
    eta: rec?.evidence.supplierEta ?? null,
    policy: reference ? { reference, proposed } : null,
    activeRecommendation: isActive && rec ? { id: rec.id, action: rec.action } : null,
    forecastFrom: '2027-01',
  }

  if (item.code === 'MAT-021') {
    return {
      ...common,
      demand: MONTHS_HISTORY.map((period, i) => ({ period, consumption: MAT021_CONSUMPTION[i]!, demand: MAT021_DEMAND[i]! })),
      forecast: MONTHS_FORECAST.map((period, i) => ({ period, p10: MAT021_P10[i]!, p50: MAT021_P50[i]!, p90: MAT021_P90[i]! })),
      leadTime: { promisedDays: 45, avgDays: 58, p90Days: 74, sample: 8 },
      openOrders: [
        { id: 'OC-4471', kind: 'PO', quantity: 3, unit: 'UND', promisedDate: '2026-12-10', eta: '2026-12-28', status: 'LATE' },
        { id: 'OC-4520', kind: 'PO', quantity: 2, unit: 'UND', issuedDate: '2026-12-09', eta: '2027-02-03', status: 'ON_TIME' },
        { id: 'SOL-1180', kind: 'REQUEST', quantity: 1, unit: 'UND', note: 'Solicitud alternativa homologada', status: 'PENDING_APPROVAL' },
      ],
    }
  }

  if (profile === 'new') {
    return { ...common, demand: [], forecast: null, forecastFrom: null, leadTime: null, openOrders: [] }
  }
  if (profile === 'zero') {
    return {
      ...common,
      demand: MONTHS_HISTORY.map((period) => ({ period, consumption: 0, demand: 0 })),
      forecast: null,
      forecastFrom: null,
      leadTime: leadTimeFor(item.code),
      openOrders: [],
    }
  }

  const level = rec?.evidence.avgMonthlyConsumption ?? 1
  const { demand, forecast } = seriesFor(item.code, level)
  return {
    ...common,
    demand,
    forecast,
    leadTime: leadTimeFor(item.code),
    openOrders: ordersFor(entry, common.inTransitRef, common.eta),
  }
}

/* ---------- Servidor simulado ---------- */

export const materialsDemo = {
  list(query: MaterialQuery): MaterialPage {
    const all = filtered(query)
    const start = (query.page - 1) * query.pageSize
    return {
      items: all.slice(start, start + query.pageSize),
      total: all.length,
      catalogTotal: catalog().length,
      page: query.page,
      pageSize: query.pageSize,
      asOf: AS_OF,
      freshness: 'fresh',
    }
  },

  /** Todo lo que cumple los filtros, para exportar. */
  listAll(query: MaterialQuery): MaterialListItem[] {
    return filtered(query)
  },

  get(code: string): MaterialDetail {
    const entry = catalog().find((candidate) => candidate.item.code === code)
    if (!entry) throw new ApiError(404)
    return detailFor(entry)
  },
}
