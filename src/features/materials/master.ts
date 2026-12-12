import type { MaterialClass } from '../../shared/types/domain'
import type { PolicyPair } from './types'

/**
 * MAESTRO DE MATERIALES DE DEMOSTRACIÓN. Ilustrativo, no proviene de Core.
 * Es la única fuente de código, descripción, clase, unidad y existencias de los 100 materiales de la demo:
 * el catálogo (`materials/demo.ts`) y las recomendaciones (`recommendations/demo.ts`) tiran de aquí,
 * así que coinciden en las dos pantallas. Eliminar junto con el modo demo.
 */

export interface MasterMaterial {
  code: string
  description: string
  materialClass: MaterialClass
  unit: string
  stockOnHand: number
  inTransit: number
  /** null = no aplica (D/E). */
  policy: PolicyPair | null
  inTransitRef: string | null
  eta: string | null
  /** Plan de mantenimiento al que remite el material (clases D/E). */
  planRef: string | null
}

export function mulberry32(seed: number) {
  let a = seed
  return () => {
    a |= 0
    a = (a + 0x6d2b79f5) | 0
    let t = Math.imul(a ^ (a >>> 15), 1 | a)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

export function pad(n: number, size = 4) {
  return String(n).padStart(size, '0')
}

/** Los diez materiales de la pantalla 05, con sus cifras exactas. */
export const HAND_MATERIALS: MasterMaterial[] = [
  { code: 'MAT-005', description: 'Empaquetadura espiral 6"', materialClass: 'C', unit: 'UND', stockOnHand: 1, inTransit: 0, policy: { pp: 1, sm: 1 }, inTransitRef: null, eta: null, planRef: null },
  { code: 'MAT-021', description: 'Sello mecánico bomba P-101', materialClass: 'B', unit: 'UND', stockOnHand: 0, inTransit: 3, policy: { pp: 2, sm: 1 }, inTransitRef: 'OC-4471', eta: '2026-12-28', planRef: null },
  { code: 'MAT-033', description: 'Impulsor bomba centrífuga', materialClass: 'B', unit: 'UND', stockOnHand: 1, inTransit: 0, policy: { pp: 2, sm: 1 }, inTransitRef: null, eta: null, planRef: null },
  { code: 'MAT-047', description: 'Rodamiento SKF 6316', materialClass: 'B', unit: 'UND', stockOnHand: 1, inTransit: 0, policy: { pp: 3, sm: 2 }, inTransitRef: null, eta: null, planRef: null },
  { code: 'MAT-061', description: 'Acople flexible bomba P-204', materialClass: 'A', unit: 'UND', stockOnHand: 4, inTransit: 0, policy: { pp: 2, sm: 1 }, inTransitRef: null, eta: null, planRef: null },
  { code: 'MAT-078', description: 'Transmisor de presión 0–600 psi', materialClass: 'A', unit: 'UND', stockOnHand: 2, inTransit: 1, policy: { pp: 2, sm: 1 }, inTransitRef: 'OC-4466', eta: '2026-12-22', planRef: null },
  { code: 'MAT-090', description: 'Kit de juntas intercambiador E-204', materialClass: 'C', unit: 'JGO', stockOnHand: 6, inTransit: 0, policy: { pp: 8, sm: 4 }, inTransitRef: null, eta: null, planRef: null },
  { code: 'MAT-112', description: 'Válvula de control 4"', materialClass: 'A', unit: 'UND', stockOnHand: 1, inTransit: 0, policy: { pp: 1, sm: 1 }, inTransitRef: null, eta: null, planRef: null },
  { code: 'MAT-140', description: 'Filtro coalescedor F-310', materialClass: 'D', unit: 'UND', stockOnHand: 0, inTransit: 2, policy: null, inTransitRef: 'OC-4480', eta: '2027-01-12', planRef: 'D-2291' },
  { code: 'MAT-155', description: 'Cable instrumentación 2×16 AWG', materialClass: 'C', unit: 'M', stockOnHand: 120, inTransit: 0, policy: { pp: 150, sm: 60 }, inTransitRef: null, eta: null, planRef: null },
]

const NOUNS = [
  'Sello mecánico', 'Rodamiento', 'Válvula de bola', 'Válvula check', 'Empaquetadura', 'Filtro de aceite',
  'Filtro de aire', 'Bomba dosificadora', 'Manómetro', 'Termopozo', 'Junta espiral', 'Brida ciega',
  'Correa en V', 'Acoplamiento flexible', 'Motor eléctrico', 'Transmisor de nivel', 'Termocupla tipo K',
  'Electroválvula', 'Tubo de intercambiador', 'Impulsor',
]
const SPECS = ['P-102', 'E-310', 'K-201', 'T-405', '6"', '4"', '2"', '150#', '300#', 'V-118', 'C-220', 'H-501']
const UNITS = ['UND', 'UND', 'UND', 'UND', 'UND', 'UND', 'UND', 'UND', 'JGO', 'M']

/** Órdenes del diseño (tablero de compras) que ningún material generado puede reutilizar. */
const RESERVED_ORDER_IDS = ['OC-4350', 'OC-4361', 'OC-4388', 'OC-4466', 'OC-4471', 'OC-4480', 'OC-4520', 'OC-4531']

/** Posiciones (dentro de los 90 generados) que son clase D y E: las recomendaciones de plan caen sobre ellas. */
export const PLAN_CLASS_INDEXES = [17, 52] as const

function generateMaterials(): MasterMaterial[] {
  const rand = mulberry32(4471)
  // Cada OC generada es única y no choca con las del diseño ni con las del tablero de órdenes (el seguimiento la usa como clave).
  const usedRefs = new Set<string>([...HAND_MATERIALS.map((m) => m.inTransitRef).filter((ref): ref is string => ref != null), ...RESERVED_ORDER_IDS])
  const uniqueRef = (n: number) => {
    let candidate = n
    while (usedRefs.has(`OC-${candidate}`)) candidate += 1
    usedRefs.add(`OC-${candidate}`)
    return `OC-${candidate}`
  }
  const pick = <T,>(list: T[]) => list[Math.floor(rand() * list.length)]!

  // MAT-001…MAT-099 sin los siete ya escritos a mano; los primeros 90.
  const taken = new Set(HAND_MATERIALS.map((m) => m.code))
  const codes: string[] = []
  for (let n = 1; n <= 99; n++) {
    const code = `MAT-${pad(n, 3)}`
    if (!taken.has(code)) codes.push(code)
  }

  return codes.slice(0, 90).map((code, index): MasterMaterial => {
    const isPlan = (PLAN_CLASS_INDEXES as readonly number[]).includes(index)
    const materialClass: MaterialClass = isPlan ? (index === PLAN_CLASS_INDEXES[0] ? 'D' : 'E') : pick<MaterialClass>(['A', 'A', 'B', 'C', 'C', 'C'])
    const stockOnHand = Math.floor(rand() * 5)
    const inTransit = rand() < 0.4 ? 1 + Math.floor(rand() * 3) : 0
    const sm = 1 + Math.floor(rand() * 2)
    const etaDay = 14 + Math.floor(rand() * 17)
    return {
      code,
      description: `${pick(NOUNS)} ${pick(SPECS)}`,
      materialClass,
      unit: pick(UNITS),
      stockOnHand,
      inTransit,
      policy: isPlan ? null : { pp: sm + 1, sm },
      inTransitRef: inTransit > 0 ? uniqueRef(4400 + Math.floor(rand() * 90)) : null,
      eta: inTransit > 0 ? `2026-12-${pad(etaDay, 2)}` : null,
      planRef: isPlan ? `D-${2290 + index}` : null,
    }
  })
}

/** Los 100 materiales: los diez del diseño primero y 90 generados de forma determinista. */
export const MASTER_MATERIALS: MasterMaterial[] = [...HAND_MATERIALS, ...generateMaterials()]

const BY_CODE = new Map(MASTER_MATERIALS.map((m) => [m.code, m]))

export function masterMaterial(code: string): MasterMaterial | undefined {
  return BY_CODE.get(code)
}
