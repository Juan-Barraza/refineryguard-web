import { MASTER_MATERIALS, mulberry32 } from '../materials/master'
import { purchaseOrdersDemo } from '../purchase-orders/demo'
import { demoStore as recommendations } from '../recommendations/demo'
import type { RiskLevel } from '../../shared/types/domain'
import { MASTER_SUPPLIERS, WORST_SUPPLIER } from './master'
import type { OtifPoint, SupplierCard, SupplierPage, SupplierSummary } from './types'

/**
 * DATOS DE DEMOSTRACIÓN de Proveedores. Ilustrativos, no provienen de Core. Solo se usan en modo demo y la
 * pantalla los marca como demo. Eliminar junto con `master.ts` cuando el modo demo ya no haga falta.
 *
 * Las «OC abiertas» salen del tablero de compras (Fase 4): el número de cada tarjeta es igual al de filas
 * de la Lista filtrada por proveedor. El resumen es lo que «entrega Core»; la interfaz no lo calcula.
 */

const AS_OF = '2026-12-11T06:00:00-05:00'
const PERIODS = ['2026-07', '2026-08', '2026-09', '2026-10', '2026-11', '2026-12']
const RISK_RANK: Record<RiskLevel, number> = { critical: 0, high: 1, medium: 2, low: 3 }

interface Profile {
  id: string
  risk: RiskLevel
  otif: number | null
  trend: Array<number | null>
  promised: number | null
  actual: number | null
  materials: string[]
}

/** Las seis tarjetas del diseño (pantalla 09) con sus cifras. El riesgo usa la escala de toda la app. */
const HAND: Profile[] = [
  { id: 'PRV-010', risk: 'critical', otif: 0.64, trend: [0.7, 0.66, 0.78, 0.62, 0.58, 0.64], promised: 45, actual: 58, materials: ['MAT-021', 'MAT-033'] },
  { id: 'PRV-005', risk: 'high', otif: 0.79, trend: [0.84, 0.8, 0.76, 0.72, 0.8, 0.77], promised: 30, actual: 36, materials: ['MAT-078'] },
  { id: 'PRV-007', risk: 'medium', otif: 0.88, trend: [0.84, 0.92, 0.87, 0.9, 0.91, 0.88], promised: 21, actual: 23, materials: ['MAT-047'] },
  { id: 'PRV-004', risk: 'low', otif: 0.91, trend: [0.9, 0.93, 0.91, 0.94, 0.92, 0.92], promised: 60, actual: 62, materials: ['MAT-112'] },
  { id: 'PRV-006', risk: 'low', otif: 0.95, trend: [0.94, 0.96, 0.97, 0.96, 0.95, 0.96], promised: 15, actual: 15, materials: ['MAT-140'] },
  { id: 'PRV-008', risk: 'low', otif: 0.97, trend: [0.96, 0.98, 0.99, 0.98, 0.97, 0.98], promised: 10, actual: 9, materials: ['MAT-005', 'MAT-090'] },
]

/**
 * Los 12 proveedores restantes. Todos de riesgo bajo y con OTIF ≥ 98 %, así que el orden de Core
 * (riesgo y luego OTIF) deja las seis tarjetas del diseño en la primera página.
 */
function generated(): Profile[] {
  const rand = mulberry32(9009)
  const taken = new Set(HAND.map((profile) => profile.id))
  const pool = MASTER_MATERIALS.slice(10)
  return MASTER_SUPPLIERS.filter((supplier) => !taken.has(supplier.id)).map((supplier, index): Profile => {
    const otif = index % 3 === 0 ? 0.99 : 0.98
    const trend = PERIODS.map(() => Math.round((0.97 + rand() * 0.025) * 1000) / 1000)
    const promised = 10 + Math.floor(rand() * 50)
    const materials = [pool[(index * 7) % pool.length]!.code]
    if (rand() < 0.4) materials.push(pool[(index * 7 + 11) % pool.length]!.code)
    return { id: supplier.id, risk: 'low', otif, trend, promised, actual: index % 4 === 0 ? promised - 1 : promised, materials }
  })
}

function cardFor(profile: Profile, openOrders: number): SupplierCard {
  const supplier = [...MASTER_SUPPLIERS, WORST_SUPPLIER].find((candidate) => candidate.id === profile.id)!
  const otifTrend: OtifPoint[] = PERIODS.map((period, index) => ({ period, otif: profile.trend[index] ?? null }))
  return {
    id: supplier.id, name: supplier.name, city: supplier.city, homologated: true, risk: profile.risk,
    otif: profile.otif, otifTrend, promisedLeadDays: profile.promised, actualLeadDays: profile.actual,
    openOrders, materialCodes: profile.materials,
  }
}

/** Ordena como lo haría Core: riesgo (crítico → bajo) y luego OTIF de menor a mayor; sin OTIF al final de su nivel. */
function ordered(cards: SupplierCard[]): SupplierCard[] {
  return [...cards].sort((a, b) =>
    RISK_RANK[a.risk] - RISK_RANK[b.risk] || (a.otif ?? 2) - (b.otif ?? 2) || a.name.localeCompare(b.name))
}

function openOrdersBySupplier(): Map<string, number> {
  const counts = new Map<string, number>()
  for (const column of purchaseOrdersDemo.board().columns) {
    for (const item of column.items) counts.set(item.supplierId, (counts.get(item.supplierId) ?? 0) + 1)
  }
  return counts
}

const WORST_CARD: Profile = { id: WORST_SUPPLIER.id, risk: 'critical', otif: null, trend: [null, null, null, null, null, null], promised: null, actual: null, materials: ['MAT-100301', 'MAT-100302', 'MAT-100303'] }

function cards(): SupplierCard[] {
  const dataset = recommendations.dataset()
  if (dataset === 'empty') return []
  const open = openOrdersBySupplier()
  const base = [...HAND, ...generated()].map((profile) => cardFor(profile, open.get(profile.id) ?? 0))
  if (dataset === 'one') return [cardFor(HAND[0]!, open.get(HAND[0]!.id) ?? 0)]
  if (dataset === 'many') {
    return Array.from({ length: 1000 }, (_, i) => {
      const source = base[i % base.length]!
      return { ...source, id: `PRV-${String(1000 + i)}`, name: `${source.name} ${Math.floor(i / base.length) + 1}`, materialCodes: [...source.materialCodes] }
    })
  }
  if (dataset === 'worst') return [cardFor(WORST_CARD, open.get(WORST_CARD.id) ?? 0), ...base]
  return base
}

const DEMO_SUMMARY: SupplierSummary = { activeCount: 18, otifAvg: 0.84, leadTimeGapDays: 9, withAlternative: 11, total: 18 }

function summary(all: SupplierCard[]): SupplierSummary {
  const dataset = recommendations.dataset()
  if (dataset === 'demo') return DEMO_SUMMARY
  if (all.length === 0) return { activeCount: 0, otifAvg: null, leadTimeGapDays: null, withAlternative: 0, total: 0 }
  // Conjuntos de prueba: cifras fijadas como las entregaría Core, sin depender de las tarjetas.
  if (dataset === 'many') return { activeCount: 1000, otifAvg: 0.84, leadTimeGapDays: 9, withAlternative: 611, total: 1000 }
  if (dataset === 'one') return { activeCount: 1, otifAvg: 0.64, leadTimeGapDays: 13, withAlternative: 1, total: 1 }
  return { activeCount: 19, otifAvg: 0.84, leadTimeGapDays: 9, withAlternative: 11, total: 19 }
}

export const suppliersDemo = {
  list(page: number, pageSize: number): SupplierPage {
    const all = ordered(cards())
    const start = (page - 1) * pageSize
    return { summary: summary(all), items: all.slice(start, start + pageSize), total: all.length, page, pageSize, asOf: AS_OF, freshness: 'fresh' }
  },

}
