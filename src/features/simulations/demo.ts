import { ApiError } from '../../shared/errors/ApiError'
import type { Role } from '../../shared/types/roles'
import { demoStore as recommendations } from '../recommendations/demo'
import { masterMaterial, MASTER_MATERIALS } from '../materials/master'
import { canProposePolicyReview } from './permissions'
import type { Band, MaterialService, MonthlyService, SimulationDetail } from './types'

/**
 * DATOS DE DEMOSTRACIÓN del laboratorio de simulaciones. Ilustrativos, no provienen de Core.
 * Solo se usan en modo demo y la pantalla los marca como demo. Eliminar junto con el modo demo.
 * Las descripciones de material salen del maestro (`materials/master.ts`): una sola fuente.
 */

export const LATEST_SIMULATION_ID = 'SIM-0093'
const FINISHED_AT = '2026-12-11T07:41:00-05:00'
const PROPOSED_AT = '2026-12-11T09:15:00-05:00'

const PERIODS = Array.from({ length: 12 }, (_, i) => `2027-${String(i + 1).padStart(2, '0')}`)
/** Medianas leídas del Figma 07 (referencia y candidata). */
const REF_P50 = [0.92, 0.9, 0.89, 0.91, 0.9, 0.88, 0.9, 0.92, 0.93, 0.91, 0.9, 0.91]
const CAND_P50 = [0.96, 0.95, 0.95, 0.97, 0.96, 0.94, 0.96, 0.97, 0.97, 0.96, 0.96, 0.96]

const band = (p50: number, spread: number): Band => ({
  p10: Math.round((p50 - spread) * 1000) / 1000,
  p50,
  p90: Math.min(1, Math.round((p50 + spread) * 1000) / 1000),
})

const MONTHLY: MonthlyService[] = PERIODS.map((period, i) => ({
  period,
  reference: band(REF_P50[i]!, 0.025),
  candidate: band(CAND_P50[i]!, 0.015),
}))

function description(code: string): string {
  return masterMaterial(code)?.description ?? code
}

const BY_MATERIAL: MaterialService[] = [
  { code: 'MAT-021', description: description('MAT-021'), reference: 0.78, candidate: 0.95 },
  { code: 'MAT-047', description: description('MAT-047'), reference: 0.84, candidate: 0.97 },
  { code: 'MAT-005', description: description('MAT-005'), reference: 1, candidate: 1 },
  { code: 'MAT-140', description: description('MAT-140'), reference: null, candidate: null },
]

const BASE: SimulationDetail = {
  id: LATEST_SIMULATION_ID,
  status: 'SUCCEEDED',
  progress: null,
  finishedAt: FINISHED_AT,
  assumptions: { horizonMonths: 12, costScenario: 'BASE', iterations: 300, seed: 42, periodFrom: '2027-01', periodTo: '2027-12', analyticsVersion: '1.4' },
  reference: { serviceLevel: 0.91, shortfallMaterialMonths: 14, avgCapitalCop: 48_230_000_000, hypotheticalCostCop: 9_410_000_000 },
  candidate: { serviceLevel: 0.96, shortfallMaterialMonths: 6, avgCapitalCop: 51_870_000_000, hypotheticalCostCop: 7_980_000_000 },
  delta: { serviceLevel: 0.05, shortfallMaterialMonths: -8, avgCapitalCop: 3_640_000_000, hypotheticalCostCop: -1_430_000_000 },
  monthly: MONTHLY,
  byMaterial: BY_MATERIAL,
  proposal: null,
}

const NULL_RESULT = { serviceLevel: null, shortfallMaterialMonths: null, avgCapitalCop: null, hypotheticalCostCop: null }

/** «Peor caso»: todos los indicadores en null, sin serie mensual y con un material de nombre muy largo. */
const WORST: SimulationDetail = {
  ...BASE,
  reference: NULL_RESULT,
  candidate: NULL_RESULT,
  delta: NULL_RESULT,
  monthly: [],
  byMaterial: [
    { code: 'MAT-100301', description: 'Cable de potencia armado 3×4/0 AWG, 15 kV, aislamiento XLPE con chaqueta de PVC — Ñandú Ñaño ÁÉÍÓÚ', reference: 0.783, candidate: 0.956 },
    { code: 'MAT-100303', description: 'SKF-NU2315-ECP-C3-HA3-ZZ-VA301-1234567890', reference: null, candidate: null },
    { code: 'MAT-100302', description: 'Jo', reference: 1, candidate: 0.5 },
  ],
}

function manyMaterials(): MaterialService[] {
  return Array.from({ length: 1000 }, (_, i) => {
    const m = MASTER_MATERIALS[i % MASTER_MATERIALS.length]!
    return { code: `MAT-${String(i + 1).padStart(4, '0')}`, description: m.description, reference: 0.7 + ((i * 7) % 30) / 100, candidate: 0.9 + ((i * 3) % 10) / 100 }
  })
}

/** Cuántas consultas devuelve «en curso» SIM-0094 antes de terminar (la tercera ya llega terminada). */
const RUNNING_POLLS = 2
const RUNNING_PROGRESS = [0.4, 0.7]

const proposals = new Map<string, SimulationDetail['proposal']>()
let runningPolls = 0

function clone<T>(value: T): T {
  return JSON.parse(JSON.stringify(value)) as T
}

function snapshot(id: string): SimulationDetail {
  const dataset = recommendations.dataset()
  if (dataset === 'empty') throw new ApiError(404)

  if (id === 'SIM-0091') {
    return { ...clone(BASE), id, status: 'FAILED', finishedAt: null, reference: NULL_RESULT, candidate: NULL_RESULT, delta: NULL_RESULT, monthly: [], byMaterial: [] }
  }
  if (id === 'SIM-0094') {
    runningPolls += 1
    if (runningPolls <= RUNNING_POLLS) {
      return { ...clone(BASE), id, status: 'RUNNING', progress: RUNNING_PROGRESS[runningPolls - 1]!, finishedAt: null, reference: NULL_RESULT, candidate: NULL_RESULT, delta: NULL_RESULT, monthly: [], byMaterial: [] }
    }
    return { ...clone(BASE), id, finishedAt: '2026-12-11T08:05:00-05:00', proposal: proposals.get(id) ?? null }
  }
  if (id !== LATEST_SIMULATION_ID) throw new ApiError(404)

  const base = dataset === 'worst' ? clone(WORST) : clone(BASE)
  if (dataset === 'many') base.byMaterial = manyMaterials()
  base.proposal = proposals.get(id) ?? null
  return base
}

export const simulationsDemo = {
  reset() {
    proposals.clear()
    runningPolls = 0
  },

  get(id: string): SimulationDetail {
    return snapshot(id)
  },

  /** Id de la última simulación terminada; null si no hay ninguna. */
  latestId(): string | null {
    return recommendations.dataset() === 'empty' ? null : LATEST_SIMULATION_ID
  },

  /** Servidor simulado: solo ADIN propone. No añade filas al store de Recomendaciones. */
  propose(id: string, _reason: string, role: Role): SimulationDetail {
    if (!canProposePolicyReview(role)) throw new ApiError(403)
    const current = snapshot(id)
    if (current.status !== 'SUCCEEDED') throw new ApiError(409, 'La simulación no ha terminado')
    if (current.proposal) throw new ApiError(409, 'Ya se envió una propuesta')
    const count = current.byMaterial.filter((m) => m.reference !== m.candidate).length
    proposals.set(id, { sentAt: PROPOSED_AT, recommendationCount: count })
    return snapshot(id)
  },

  /** Solo demo: deshace la última propuesta. */
  undoPropose(id: string): SimulationDetail {
    proposals.delete(id)
    return snapshot(id)
  },
}
