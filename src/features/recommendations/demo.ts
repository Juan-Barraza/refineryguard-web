import { ApiError } from '../../shared/errors/ApiError'
import { shortName } from '../../shared/formatters'
import { masterMaterial, MASTER_MATERIALS, HAND_MATERIALS, mulberry32, pad, PLAN_CLASS_INDEXES } from '../materials/master'
import type { ActionType, MaterialClass, RiskLevel } from '../../shared/types/domain'
import type { Role } from '../../shared/types/roles'
import { isActionAllowed } from './permissions'
import type {
  ActionPayload,
  AnalysisJob,
  AuditEntry,
  Decision,
  EvidenceDto,
  FlowStep,
  RecommendationActionType,
  RecommendationDetail,
  RecommendationListItem,
  RecommendationPage,
  RecommendationQuery,
  RecommendationStatus,
  StockProjection,
} from './types'

/**
 * DATOS DE DEMOSTRACIÓN. Ilustrativos, no provienen de Core.
 * Este archivo simula al servidor (lista, detalle, acciones y análisis) y solo se usa en modo demo;
 * la interfaz marca esos datos como demo. Eliminar este archivo cuando el modo demo ya no haga falta.
 * La lógica de la recomendación (qué acción, cuánto, cuándo) viene fijada aquí, nunca se calcula en la UI.
 */

const GENERATED_AT = '2026-12-11T06:02:00-05:00'
const VALIDATED_AT = '2026-12-11T09:14:00-05:00'
const JOB_ID = 'JOB-7731'

/* ---------- Registros ---------- */

interface Stamp {
  by: string
  role: Role
  at: string
  reason: string
}

interface Facts {
  validated?: Stamp
  approved?: Stamp
  rejected?: Stamp & { stage: 'validation' | 'approval' }
}

interface Row {
  id: string
  materialCode: string
  description: string
  materialClass: MaterialClass
  action: ActionType
  quantity: number | null
  unit: string
  dueDate: string | null
  risk: RiskLevel
  owner: string | null
  status: RecommendationStatus
}

const HAND_ROWS: Row[] = [
  { id: 'REC-0142', materialCode: 'MAT-021', description: 'Sello mecánico bomba P-101', materialClass: 'B', action: 'EXPEDITE', quantity: 3, unit: 'UND', dueDate: '2026-12-11', risk: 'critical', owner: 'Compras · L. Pérez', status: 'VALIDATED' },
  { id: 'REC-0143', materialCode: 'MAT-047', description: 'Rodamiento SKF 6316', materialClass: 'B', action: 'BUY', quantity: 4, unit: 'UND', dueDate: '2026-12-13', risk: 'critical', owner: 'Planeación · A. Ríos', status: 'PENDING_VALIDATION' },
  { id: 'REC-0144', materialCode: 'MAT-112', description: 'Válvula de control 4"', materialClass: 'A', action: 'REVIEW_PLAN', quantity: null, unit: 'UND', dueDate: '2026-12-15', risk: 'high', owner: 'Mantenimiento · J. Díaz', status: 'IN_REVIEW' },
  { id: 'REC-0145', materialCode: 'MAT-033', description: 'Impulsor bomba centrífuga', materialClass: 'B', action: 'BUY', quantity: 2, unit: 'UND', dueDate: '2026-12-20', risk: 'high', owner: 'Planeación · A. Ríos', status: 'APPROVED' },
  { id: 'REC-0146', materialCode: 'MAT-078', description: 'Transmisor de presión 0–600 psi', materialClass: 'A', action: 'REVIEW_POLICY', quantity: null, unit: 'UND', dueDate: '2026-12-18', risk: 'medium', owner: 'Ingeniería · M. Gómez', status: 'PENDING_VALIDATION' },
  { id: 'REC-0147', materialCode: 'MAT-090', description: 'Kit de juntas intercambiador E-204', materialClass: 'C', action: 'BUY', quantity: 12, unit: 'JGO', dueDate: '2026-12-27', risk: 'medium', owner: 'Planeación · A. Ríos', status: 'PENDING_VALIDATION' },
  { id: 'REC-0148', materialCode: 'MAT-005', description: 'Empaquetadura espiral 6"', materialClass: 'C', action: 'NONE', quantity: 0, unit: 'UND', dueDate: null, risk: 'low', owner: null, status: 'CLOSED' },
  { id: 'REC-0149', materialCode: 'MAT-061', description: 'Acople flexible bomba P-204', materialClass: 'A', action: 'NONE', quantity: 0, unit: 'UND', dueDate: null, risk: 'low', owner: null, status: 'CLOSED' },
  { id: 'REC-0150', materialCode: 'MAT-140', description: 'Filtro coalescedor F-310', materialClass: 'D', action: 'REVIEW_PLAN', quantity: null, unit: 'UND', dueDate: '2026-12-19', risk: 'medium', owner: 'Mantenimiento · J. Díaz', status: 'PENDING_VALIDATION' },
  { id: 'REC-0151', materialCode: 'MAT-155', description: 'Cable instrumentación 2×16 AWG', materialClass: 'C', action: 'BUY', quantity: 200, unit: 'M', dueDate: '2026-12-22', risk: 'medium', owner: 'Planeación · A. Ríos', status: 'PENDING_VALIDATION' },
]

const OWNER_BY_ACTION: Record<ActionType, string[]> = {
  BUY: ['Planeación · A. Ríos', 'Compras · L. Pérez'],
  EXPEDITE: ['Compras · L. Pérez'],
  REVIEW_POLICY: ['Ingeniería · M. Gómez'],
  REVIEW_PLAN: ['Mantenimiento · J. Díaz'],
  NONE: [],
}

const RISK_RANK: Record<RiskLevel, number> = { critical: 0, high: 1, medium: 2, low: 3 }

function generateRows(): Row[] {
  const rand = mulberry32(2026)
  const pick = <T,>(list: T[]) => list[Math.floor(rand() * list.length)]!

  // Resto de acciones para que el resumen sea 18 / 6 / 9 / 4 / 63 junto con las 10 filas escritas a mano.
  const actions: ActionType[] = [
    ...Array<ActionType>(14).fill('BUY'),
    ...Array<ActionType>(5).fill('EXPEDITE'),
    ...Array<ActionType>(8).fill('REVIEW_POLICY'),
    ...Array<ActionType>(2).fill('REVIEW_PLAN'),
    ...Array<ActionType>(61).fill('NONE'),
  ]
  for (let i = actions.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1))
    ;[actions[i], actions[j]] = [actions[j]!, actions[i]!]
  }
  // Los planes de mantenimiento recaen sobre los materiales de clase D y E del maestro.
  PLAN_CLASS_INDEXES.forEach((target) => {
    if (actions[target] === 'REVIEW_PLAN') return
    const from = actions.findIndex((action, index) => action === 'REVIEW_PLAN' && !(PLAN_CLASS_INDEXES as readonly number[]).includes(index))
    ;[actions[target], actions[from]] = [actions[from]!, actions[target]!]
  })

  const materials = MASTER_MATERIALS.slice(HAND_MATERIALS.length)

  let actionable = 0
  const rows = actions.map((action, index): Row => {
    const material = materials[index]!
    const isNone = action === 'NONE'
    let risk: RiskLevel = 'low'
    if (!isNone) {
      actionable += 1
      risk = actionable <= 10 ? 'critical' : actionable <= 18 ? 'high' : 'medium'
    }
    const dueDay = 12 + Math.floor(rand() * 19)
    const status: RecommendationStatus = isNone
      ? 'CLOSED'
      : pick<RecommendationStatus>(['PENDING_VALIDATION', 'PENDING_VALIDATION', 'PENDING_VALIDATION', 'VALIDATED', 'VALIDATED', 'IN_REVIEW', 'APPROVED'])
    const quantity = action === 'BUY' || action === 'EXPEDITE' ? 1 + Math.floor(rand() * 12) : isNone ? 0 : null
    const owners = OWNER_BY_ACTION[action]
    return {
      id: `REC-${pad(152 + index)}`,
      materialCode: material.code,
      description: material.description,
      materialClass: material.materialClass,
      action,
      quantity,
      unit: material.unit,
      dueDate: isNone ? null : `2026-12-${pad(dueDay, 2)}`,
      risk,
      owner: owners.length ? pick(owners) : null,
      status,
    }
  })

  return rows.sort(
    (a, b) =>
      RISK_RANK[a.risk] - RISK_RANK[b.risk] ||
      (a.dueDate ?? '9').localeCompare(b.dueDate ?? '9') ||
      a.id.localeCompare(b.id),
  )
}

/* ---------- Detalle ---------- */

function titleFor(row: Row): string {
  switch (row.action) {
    case 'BUY': return `Comprar ${row.quantity ?? ''} ${row.unit} de ${row.materialCode}`.replace('  ', ' ')
    case 'EXPEDITE': return `Acelerar OC-${4400 + (Number(row.materialCode.slice(4)) % 90)} para ${row.materialCode}`
    case 'REVIEW_POLICY': return `Revisar la política de ${row.materialCode}`
    case 'REVIEW_PLAN': return `Revisar el plan de ${row.materialCode}`
    default: return `Sin acción para ${row.materialCode}`
  }
}

const REASON_BY_ACTION: Record<ActionType, string> = {
  BUY: 'La posición de inventario queda por debajo del mínimo antes de la próxima recepción. Emitir la compra con el proveedor homologado.',
  EXPEDITE: 'La recepción prevista llega después de la necesidad del plan. Gestionar entrega anticipada con el proveedor homologado.',
  REVIEW_POLICY: 'El consumo reciente se aleja de la política vigente. Ingeniería debe revisar el punto de pedido y el stock de seguridad.',
  REVIEW_PLAN: 'El plan de mantenimiento cambió su fecha requerida. Revisar la reserva del material y la fecha límite de compra.',
  NONE: 'La posición cubre la demanda del horizonte. No se requiere compra.',
}

function evidenceFor(row: Row, rand: () => number): EvidenceDto {
  const material = masterMaterial(row.materialCode)
  if (material) {
    return {
      stockOnHand: material.stockOnHand,
      inTransit: material.inTransit,
      inTransitRef: material.inTransitRef,
      position: material.stockOnHand + material.inTransit,
      policy: material.policy,
      avgMonthlyConsumption: row.materialCode === 'MAT-021' ? 1.4 : row.materialCode === 'MAT-005' ? 0.2 : Math.round((0.4 + rand() * 3) * 10) / 10,
      supplierEta: material.eta,
    }
  }
  const stock = Math.floor(rand() * 5)
  const transit = row.action === 'NONE' ? 0 : Math.floor(rand() * 4)
  const sm = 1 + Math.floor(rand() * 2)
  const dueDay = row.dueDate ? Number(row.dueDate.slice(8)) : 28
  const ref = transit > 0 ? `OC-${4400 + Math.floor(rand() * 90)}` : null
  return {
    stockOnHand: stock,
    inTransit: transit,
    inTransitRef: ref,
    position: stock + transit,
    policy: row.materialClass === 'D' || row.materialClass === 'E' ? null : { pp: sm + 1, sm },
    avgMonthlyConsumption: Math.round((0.4 + rand() * 3) * 10) / 10,
    supplierEta: transit > 0 ? `2026-12-${pad(Math.min(31, dueDay + 2 + Math.floor(rand() * 8)), 2)}` : null,
  }
}

const DAYS = Array.from({ length: 31 }, (_, i) => `2026-12-${pad(i + 1, 2)}`)

function stepSeries(from: number, level: number, base = 0): number[] {
  return DAYS.map((_, i) => (i + 1 >= from ? level : base))
}

function projectionFor(row: Row, evidence: EvidenceDto): StockProjection | null {
  if (row.materialCode === 'MAT-021') {
    return {
      unit: 'UND',
      days: DAYS,
      series: [
        { key: 'physical', label: 'Stock físico proyectado', values: stepSeries(99, 0) },
        { key: 'withOrder', label: 'Con OC-4471 (ETA revisada)', values: stepSeries(28, 3) },
        { key: 'expedited', label: 'Si se acelera', values: stepSeries(18, 3) },
        { key: 'safety', label: 'Stock de seguridad', values: stepSeries(1, 1) },
      ],
      planNeed: { date: '2026-12-20', label: 'Necesidad plan D-2291' },
      gap: { from: '2026-12-20', to: '2026-12-28', label: '8 días sin cobertura' },
      note: { date: '2026-12-18', text: 'Si se acelera: recepción 18 dic' },
    }
  }
  if ((row.action !== 'BUY' && row.action !== 'EXPEDITE') || !row.dueDate) return null
  const stock = evidence.stockOnHand ?? 0
  const arrival = evidence.supplierEta ? Number(evidence.supplierEta.slice(8)) : 99
  const need = Number(row.dueDate.slice(8))
  const level = stock + (evidence.inTransit ?? 0)
  const gapDays = arrival > need && arrival <= 31 ? arrival - need : 0
  return {
    unit: row.unit,
    days: DAYS,
    series: [
      { key: 'physical', label: 'Stock físico proyectado', values: stepSeries(99, stock, stock) },
      { key: 'withOrder', label: evidence.inTransitRef ? `Con ${evidence.inTransitRef} (ETA revisada)` : 'Con la orden en tránsito', values: stepSeries(arrival, level, stock) },
      { key: 'safety', label: 'Stock de seguridad', values: stepSeries(1, evidence.policy?.sm ?? 1) },
    ],
    planNeed: { date: row.dueDate, label: 'Necesidad del plan' },
    gap: gapDays > 0 ? { from: row.dueDate, to: `2026-12-${pad(arrival, 2)}`, label: `${gapDays} días sin cobertura` } : null,
    note: null,
  }
}

function followUpFor(row: Row): string {
  const area = row.owner?.split(' · ')[0] ?? 'El responsable'
  const what =
    row.action === 'EXPEDITE' ? 'para gestionar la entrega anticipada'
    : row.action === 'BUY' ? 'para emitir la compra'
    : 'para dar seguimiento'
  return `${area} ya fue notificada ${what}.`
}

function buildFlow(row: Row, status: RecommendationStatus, facts: Facts): FlowStep[] {
  const rejected = facts.rejected
  const validated = facts.validated
  const approved = facts.approved
  const area = row.owner?.split(' · ')[0] ?? 'Compras'

  const generated: FlowStep = { key: 'generated', label: 'Generada por análisis', state: 'done', actor: `${JOB_ID} · Core`, at: GENERATED_AT }

  let validation: FlowStep
  if (validated) validation = { key: 'validation', label: 'Validada por Ingeniería', state: 'done', actor: shortName(validated.by), actorRole: validated.role, note: `«${validated.reason}»`, at: validated.at }
  else if (rejected?.stage === 'validation') validation = { key: 'validation', label: 'Validada por Ingeniería', state: 'rejected', actor: shortName(rejected.by), actorRole: rejected.role, tag: 'Rechazada', note: `«${rejected.reason}»`, at: rejected.at }
  else if (status === 'CLOSED') validation = { key: 'validation', label: 'Validada por Ingeniería', state: 'skipped', actor: 'Ingeniería', tag: 'No aplica' }
  else validation = { key: 'validation', label: 'Validada por Ingeniería', state: 'current', actor: 'Ingeniería · M. Gómez', actorRole: 'ENGINEERING', tag: 'Pendiente' }

  let approval: FlowStep
  if (approved) approval = { key: 'approval', label: 'Aprobación de Planeación', state: 'done', actor: shortName(approved.by), actorRole: approved.role, note: `«${approved.reason}»`, at: approved.at }
  else if (rejected?.stage === 'approval') approval = { key: 'approval', label: 'Aprobación de Planeación', state: 'rejected', actor: shortName(rejected.by), actorRole: rejected.role, tag: 'Rechazada', note: `«${rejected.reason}»`, at: rejected.at }
  else if (status === 'CLOSED' || rejected) approval = { key: 'approval', label: 'Aprobación de Planeación', state: 'skipped', actor: 'Planeación', tag: 'No aplica' }
  else if (validation.state === 'done') approval = { key: 'approval', label: 'Aprobación de Planeación', state: 'current', actor: 'A. Ríos', actorRole: 'ADIN', tag: status === 'IN_REVIEW' ? 'En revisión' : 'Pendiente' }
  else approval = { key: 'approval', label: 'Aprobación de Planeación', state: 'waiting', actor: 'A. Ríos', actorRole: 'ADIN', tag: 'En espera' }

  const budget: FlowStep = { key: 'budget', label: 'Aprobación presupuestal', state: 'skipped', actor: 'Gerencia · solo si supera $50 M', tag: 'No aplica' }

  let supplier: FlowStep
  const supplierActor = row.owner ?? area
  if (approved) supplier = { key: 'supplier', label: 'Gestión con proveedor', state: 'current', actor: supplierActor, tag: 'En curso' }
  else if (rejected || status === 'CLOSED') supplier = { key: 'supplier', label: 'Gestión con proveedor', state: 'skipped', actor: supplierActor, tag: 'No aplica' }
  else supplier = { key: 'supplier', label: 'Gestión con proveedor', state: 'waiting', actor: supplierActor, tag: 'En espera' }

  return [generated, validation, approval, budget, supplier]
}

function auditFrom(id: string, facts: Facts, version: number): AuditEntry[] {
  const entries: AuditEntry[] = [{ at: GENERATED_AT, actor: 'Core', text: `generó ${id} (v1) desde ${JOB_ID}`, version: 1 }]
  if (facts.validated) {
    entries.push({ at: facts.validated.at, actor: shortName(facts.validated.by), text: `validó (v${version}) · «${facts.validated.reason}»`, version })
  }
  if (facts.approved) {
    entries.push({ at: facts.approved.at, actor: shortName(facts.approved.by), text: `aprobó (v${version}) · «${facts.approved.reason}»`, version })
  }
  return entries
}

interface Internal {
  detail: RecommendationDetail
  facts: Facts
  row: Row
  /** Estados anteriores para «Deshacer» (solo demo). */
  history: Array<{ detail: RecommendationDetail; facts: Facts }>
}

function clone<T>(value: T): T {
  return JSON.parse(JSON.stringify(value)) as T
}

/* ---------- Conjuntos de datos para probar la interfaz (solo desarrollo) ---------- */

export type DemoDataset = 'demo' | 'worst' | 'empty' | 'one' | 'many'
export const DEMO_DATASETS: ReadonlyArray<{ id: DemoDataset; label: string }> = [
  { id: 'demo', label: 'Demo' },
  { id: 'worst', label: 'Peor caso' },
  { id: 'empty', label: 'Vacío' },
  { id: 'one', label: 'Uno' },
  { id: 'many', label: '1.000' },
]

/** Valores reales de catálogo y de nómina, no texto aleatorio: nombres compuestos, códigos de fabricante sin espacios, cantidades de metros. */
const WORST_ROWS: Row[] = [
  { id: 'REC-0901', materialCode: 'MAT-100234', description: 'Transmisor de presión diferencial con sello remoto de diafragma, rango 0–600 psi, conexión 1/2" NPT, acero inoxidable 316L', materialClass: 'A', action: 'REVIEW_POLICY', quantity: 1_250_000, unit: 'UND', dueDate: '2026-12-11', risk: 'critical', owner: 'Mantenimiento · Alejandra Wiśniewska-Kowalczyk', status: 'PENDING_VALIDATION' },
  { id: 'REC-0902', materialCode: 'MAT-000007', description: 'Jo', materialClass: 'C', action: 'NONE', quantity: null, unit: 'UND', dueDate: null, risk: 'low', owner: null, status: 'CLOSED' },
  { id: 'REC-0903', materialCode: 'MAT-000008', description: 'SKF-NU2315-ECP-C3-HA3-ZZ-VA301-1234567890', materialClass: 'B', action: 'BUY', quantity: 0, unit: 'JGO', dueDate: '2026-12-14', risk: 'high', owner: 'Planeación · A. Ríos', status: 'VALIDATED' },
  { id: 'REC-0904', materialCode: 'MAT-000009', description: 'Cable de control apantallado 12×1,5 mm² — Ñandú ÁÉÍÓÚ', materialClass: 'E', action: 'REVIEW_PLAN', quantity: 12_500, unit: 'M', dueDate: '2026-12-30', risk: 'medium', owner: 'Compras · Bartholomew Fitzgerald-Northwind', status: 'IN_REVIEW' },
  { id: 'REC-0905', materialCode: 'MAT-000010', description: 'Empaquetadura de grafito flexible trenzada con refuerzo de Inconel', materialClass: 'D', action: 'EXPEDITE', quantity: 1, unit: 'UND', dueDate: '2026-12-12', risk: 'critical', owner: 'Compras · L. Pérez', status: 'APPROVED' },
]

function rowsFor(dataset: DemoDataset): Row[] {
  const base = [...HAND_ROWS, ...generateRows()]
  switch (dataset) {
    case 'worst': return [...WORST_ROWS, ...base]
    case 'empty': return []
    case 'one': return [HAND_ROWS[0]!]
    case 'many':
      return Array.from({ length: 1000 }, (_, i) => ({ ...base[i % base.length]!, id: `REC-${pad(2000 + i)}`, materialCode: `MAT-${pad(i + 1, 3)}` }))
    default: return base
  }
}

function buildRecords(dataset: DemoDataset = 'demo'): Map<string, Internal> {
  const rand = mulberry32(7731)
  const map = new Map<string, Internal>()
  const rows = rowsFor(dataset)

  for (const row of rows) {
    const facts: Facts = {}
    let version = 1
    if (row.id === 'REC-0142') {
      facts.validated = { by: 'M. Gómez', role: 'ENGINEERING', at: VALIDATED_AT, reason: 'Cambio A/B consistente' }
      version = 3
    } else if (row.status === 'VALIDATED' || row.status === 'IN_REVIEW' || row.status === 'APPROVED') {
      facts.validated = { by: 'M. Gómez', role: 'ENGINEERING', at: VALIDATED_AT, reason: 'Consumo y plazos consistentes' }
      version = 2
    }
    if (row.status === 'APPROVED') {
      facts.approved = { by: 'A. Ríos', role: 'ADIN', at: '2026-12-10T16:05:00-05:00', reason: 'Compra dentro del presupuesto del trimestre' }
    }

    const evidence = evidenceFor(row, rand)
    const isHand0142 = row.id === 'REC-0142'
    const decision: Decision | null = facts.approved
      ? { kind: 'approved', by: facts.approved.by, byRole: 'ADIN', at: facts.approved.at, reason: facts.approved.reason, followUp: followUpFor(row) }
      : null

    const detail: RecommendationDetail = {
      ...row,
      version,
      title: isHand0142 ? 'Acelerar OC-4471 para MAT-021' : titleFor(row),
      targetDate: isHand0142 ? '2026-12-18' : row.dueDate,
      reason: isHand0142
        ? 'Stock físico en 0. La ETA revisada (28 dic) llega 8 días después de la necesidad del plan D-2291 (20 dic). Gestionar entrega anticipada con el proveedor homologado.'
        : row.materialCode === 'MAT-005'
          ? 'Stock 1 con PP = SM = 1. La posición cubre la demanda del horizonte; no se requiere compra.'
          : REASON_BY_ACTION[row.action],
      evidence,
      flow: buildFlow(row, row.status, facts),
      audit: [],
      decision,
      projection: projectionFor(row, evidence),
    }
    detail.audit = auditFrom(row.id, facts, version)
    if (row.id === 'REC-0901') {
      detail.reason =
        'El consumo de los últimos 12 meses supera en más del doble la demanda con la que se calculó el punto de pedido vigente. Con el plazo del proveedor homologado y la parada programada del tren 2, la política actual deja el material sin cobertura durante la ventana de mantenimiento. Ingeniería debe revisar el stock de seguridad antes de la próxima emisión de compra.'
    }
    map.set(row.id, { detail, facts, row, history: [] })
  }
  return map
}

/* ---------- Servidor simulado ---------- */

export const DEMO_TOTAL = 100
export const DEMO_SUMMARY: Record<ActionType, number> = { BUY: 18, EXPEDITE: 6, REVIEW_POLICY: 9, REVIEW_PLAN: 4, NONE: 63 }

/** Interruptores que la pantalla expone en modo demo para recorrer los casos de error. */
export const demoControls = { conflictNext: false, analysisFails: false }

export const DATASET_KEY = 'ecostock.demo-dataset'

/** Solo desarrollo: recuerda el conjunto elegido al recargar. En producción siempre es «demo». */
function storedDataset(): DemoDataset {
  if (!import.meta.env.DEV) return 'demo'
  try {
    const saved = window.sessionStorage.getItem(DATASET_KEY)
    return DEMO_DATASETS.find((d) => d.id === saved)?.id ?? 'demo'
  } catch {
    return 'demo'
  }
}

let dataset: DemoDataset = storedDataset()
let records = buildRecords(dataset)
let jobCounter = 7731
const jobs = new Map<string, { startedAt: number; fails: boolean }>()
let analysisDurationMs = 9000

function normalize(text: string) {
  return text.normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase()
}

function toListItem(detail: RecommendationDetail): RecommendationListItem {
  const { id, materialCode, description, materialClass, action, quantity, unit, dueDate, risk, owner, status } = detail
  return { id, materialCode, description, materialClass, action, quantity, unit, dueDate, risk, owner, status }
}

export const demoStore = {
  /** Reinicia el estado (pruebas y botón «Restablecer demo»). */
  reset() {
    dataset = 'demo'
    records = buildRecords()
    jobs.clear()
    jobCounter = 7731
    demoControls.conflictNext = false
    demoControls.analysisFails = false
    analysisDurationMs = 9000
  },

  /** Cambia el conjunto de datos de prueba (solo desarrollo). */
  setDataset(next: DemoDataset) {
    dataset = next
    records = buildRecords(next)
  },

  dataset(): DemoDataset {
    return dataset
  },

  setAnalysisDuration(ms: number) {
    analysisDurationMs = ms
  },

  summary(): Record<ActionType, number> {
    const counts: Record<ActionType, number> = { BUY: 0, EXPEDITE: 0, REVIEW_POLICY: 0, REVIEW_PLAN: 0, NONE: 0 }
    for (const { detail } of records.values()) counts[detail.action] += 1
    return counts
  },

  list(query: RecommendationQuery): RecommendationPage {
    const needle = query.q ? normalize(query.q.trim()) : ''
    const filtered = [...records.values()]
      .map(({ detail }) => detail)
      .filter((d) => !query.materialClass || d.materialClass === query.materialClass)
      .filter((d) => !query.action || d.action === query.action)
      .filter((d) => !query.risk?.length || query.risk.includes(d.risk))
      .filter(
        (d) =>
          !needle ||
          normalize(`${d.materialCode} ${d.id} ${d.description} ${d.owner ?? ''}`).includes(needle),
      )
    const start = (query.page - 1) * query.pageSize
    return {
      items: filtered.slice(start, start + query.pageSize).map(toListItem),
      total: filtered.length,
      page: query.page,
      pageSize: query.pageSize,
      summary: { byAction: this.summary() },
      asOf: '2026-12-11T06:00:00-05:00',
      freshness: 'fresh',
    }
  },

  /** Todas las recomendaciones del conjunto de datos actual (para que el catálogo tome su acción y riesgo). */
  all(): RecommendationDetail[] {
    return [...records.values()].map(({ detail }) => detail)
  },

  get(id: string): RecommendationDetail {
    const record = records.get(id)
    if (!record) throw new ApiError(404)
    return clone(record.detail)
  },

  act(id: string, kind: RecommendationActionType, payload: ActionPayload, actor: { name: string; role: Role }): RecommendationDetail {
    const record = records.get(id)
    if (!record) throw new ApiError(404)
    const { detail, facts, row } = record

    if (!isActionAllowed(actor.role, detail.status, kind)) throw new ApiError(403)

    const reason = payload.reason.trim()
    if (!reason) throw new ApiError(422, 'Escribe el motivo.', { fields: { reason: 'El motivo es obligatorio.' } })

    if (demoControls.conflictNext) {
      demoControls.conflictNext = false
      detail.version += 1
      detail.audit.push({ at: new Date().toISOString(), actor: 'Core', text: `actualizó ${id} (v${detail.version})`, version: detail.version })
      throw new ApiError(409, undefined, { currentVersion: detail.version })
    }
    if (payload.version !== detail.version) throw new ApiError(409, undefined, { currentVersion: detail.version })

    record.history.push({ detail: clone(detail), facts: clone(facts) })

    const now = new Date().toISOString()
    const stamp: Stamp = { by: actor.name, role: actor.role, at: now, reason }
    const appliedOn = detail.version

    if (kind === 'validate') {
      facts.validated = stamp
      detail.status = 'VALIDATED'
      detail.decision = { kind: 'validated', by: actor.name, byRole: actor.role, at: now, reason, followUp: 'Planeación ya puede aprobarla.' }
      detail.audit.push({ at: now, actor: shortName(actor.name), text: `validó (v${appliedOn}) · «${reason}»`, version: appliedOn })
    } else if (kind === 'approve') {
      facts.approved = stamp
      detail.status = 'APPROVED'
      detail.decision = { kind: 'approved', by: actor.name, byRole: actor.role, at: now, reason, followUp: followUpFor(row) }
      detail.audit.push({ at: now, actor: shortName(actor.name), text: `aprobó (v${appliedOn}) · «${reason}»`, version: appliedOn })
    } else {
      facts.rejected = { ...stamp, stage: actor.role === 'ENGINEERING' ? 'validation' : 'approval' }
      detail.status = 'REJECTED'
      detail.decision = { kind: 'rejected', by: actor.name, byRole: actor.role, at: now, reason, followUp: null }
      detail.audit.push({ at: now, actor: shortName(actor.name), text: `rechazó (v${appliedOn}) · «${reason}»`, version: appliedOn })
    }
    detail.version += 1
    detail.flow = buildFlow(row, detail.status, facts)
    return clone(detail)
  },

  /** Solo demo: deshace la última acción. Core no ofrece esta operación. */
  undo(id: string): RecommendationDetail {
    const record = records.get(id)
    if (!record) throw new ApiError(404)
    const previous = record.history.pop()
    if (!previous) throw new ApiError(409, 'No hay nada que deshacer.', { currentVersion: record.detail.version })
    const nextVersion = record.detail.version + 1
    record.detail = { ...previous.detail, version: nextVersion }
    record.facts = previous.facts
    record.detail.audit.push({ at: new Date().toISOString(), actor: 'Core', text: `restauró ${id} (v${nextVersion}) · deshacer`, version: nextVersion })
    return clone(record.detail)
  },

  startAnalysis(): { jobId: string } {
    jobCounter += 1
    const jobId = `JOB-${jobCounter}`
    jobs.set(jobId, { startedAt: Date.now(), fails: demoControls.analysisFails })
    return { jobId }
  },

  getJob(jobId: string): AnalysisJob {
    const job = jobs.get(jobId)
    if (!job) throw new ApiError(404)
    const elapsed = Date.now() - job.startedAt
    const done = elapsed >= analysisDurationMs
    return {
      id: jobId,
      status: done ? (job.fails ? 'FAILED' : 'SUCCEEDED') : 'RUNNING',
      progress: done ? (job.fails ? 0.64 : 1) : Math.min(0.99, elapsed / analysisDurationMs),
      materials: 100,
      months: 12,
    }
  },
}
