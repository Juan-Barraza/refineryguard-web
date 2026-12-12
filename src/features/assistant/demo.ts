import { ApiError } from '../../shared/errors/ApiError'
import { formatCivilDate, formatQuantity } from '../../shared/formatters'
import { ACTION_LABEL, PLAN_STATUS_LABEL, PO_STATUS_LABEL, RISK_META, STATUS_LABEL } from '../../shared/labels'
import { maintenanceDemo } from '../maintenance/demo'
import { materialsDemo } from '../materials/demo'
import { purchaseOrdersDemo } from '../purchase-orders/demo'
import { demoStore as recommendationsDemo } from '../recommendations/demo'
import type { AssistantAnswer, AssistantAction, AssistantQuestion, AssistantStatus, AssistantTarget, EvidenceRef } from './types'

/**
 * DATOS DE DEMOSTRACIÓN del asistente. Ilustrativos, no provienen de Core: aquí hace de «Core».
 * Solo se usan en modo demo y el panel los marca como demo. Eliminar junto con el modo demo.
 *
 * No copia datos: toma todo de los accesos demo de cada pantalla (materiales, órdenes, planes, recomendaciones),
 * así las cifras del asistente coinciden con las de las pantallas.
 */

const AS_OF = '2026-12-11T06:00:00-05:00'
const MAX_CHIPS = 12

export type DemoEngine = 'LLM' | 'RULES' | 'DOWN'

/** Interruptores de demo: motor del asistente y espera simulada (ms, mínimo y máximo). */
export const demoAssistant = {
  engine: 'LLM' as DemoEngine,
  /** Solo desarrollo (break-ui): responde con el peor caso realista de longitudes y cantidades. */
  worst: false,
  delayMs: [900, 1400] as [number, number],
}

export const DEMO_SUGGESTIONS = [
  '¿Por qué hay que acelerar MAT-021 y qué pasa si no lo hacemos?',
  '¿Qué órdenes vienen atrasadas?',
  '¿Qué le falta al plan D-2291?',
] as const

let answerCounter = 880

function normalize(text: string) {
  return text.normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase()
}

/** Primer código de la pregunta (MAT-, OC-, REC-, D-/E-), en mayúsculas. */
export function findCode(text: string): { code: string; kind: AssistantTarget['kind'] } | null {
  const match = /\b(MAT-\d{1,6}|OC-\d{1,6}|REC-\d{1,6}|[DE]-\d{1,6})\b/i.exec(text)
  if (!match) return null
  const code = match[1]!.toUpperCase()
  if (code.startsWith('MAT-')) return { code, kind: 'MATERIAL' }
  if (code.startsWith('OC-')) return { code, kind: 'PURCHASE_ORDER' }
  if (code.startsWith('REC-')) return { code, kind: 'RECOMMENDATION' }
  return { code, kind: 'PLAN' }
}

interface Draft {
  /** Resumen con LLM. */
  llm: string[]
  /** Explicación de reglas, sin LLM. */
  rules: string[]
  evidence: EvidenceRef[]
  actions: AssistantAction[]
}

function wait(signal?: AbortSignal): Promise<void> {
  const [min, max] = demoAssistant.delayMs
  const ms = min + Math.random() * Math.max(0, max - min)
  return new Promise((resolve, reject) => {
    if (signal?.aborted) return reject(new DOMException('Cancelado', 'AbortError'))
    const timer = setTimeout(() => {
      signal?.removeEventListener('abort', onAbort)
      resolve()
    }, ms)
    function onAbort() {
      clearTimeout(timer)
      reject(new DOMException('Cancelado', 'AbortError'))
    }
    signal?.addEventListener('abort', onAbort, { once: true })
  })
}

function chip(id: string, label: string, target: AssistantTarget): EvidenceRef {
  return { id, label, target }
}

/* ---------- Respuesta del guion (Figma 12) ---------- */

function mat021Script(): Draft {
  return {
    llm: [
      'El sello mecánico de la bomba P-101 está en 0 unidades en bodega. Las 3 unidades de la OC-4471 llegan el 28 de diciembre, pero el plan de mantenimiento D-2291 las necesita el 20.',
      'Si no se acelera, la parada quedaría 8 días sin repuesto. Si el proveedor confirma entrega anticipada el 18 de diciembre, el plan queda cubierto.',
    ],
    rules: ['Stock 0 y ETA posterior a la fecha requerida → Acelerar.'],
    evidence: [
      chip('EV-881', 'Stock físico 0', { kind: 'MATERIAL', ref: 'MAT-021' }),
      chip('EV-886', 'ETA 28 dic', { kind: 'PURCHASE_ORDER', ref: 'OC-4471' }),
      chip('OC-4471', 'Orden', { kind: 'PURCHASE_ORDER', ref: 'OC-4471' }),
      chip('D-2291', 'Plan', { kind: 'PLAN', ref: 'D-2291' }),
      chip('REC-0142', 'Recomendación', { kind: 'RECOMMENDATION', ref: 'REC-0142' }),
    ],
    actions: [{ kind: 'OPEN', label: 'Abrir REC-0142', target: { kind: 'RECOMMENDATION', ref: 'REC-0142' } }],
  }
}

/**
 * Peor caso realista (break-ui): párrafos largos de un LLM, 12 fichas (el tope), códigos sin espacios, etiquetas largas
 * y una acción con nombre de equipo largo. Entra por el mismo borde que las respuestas normales.
 */
function worstDraft(): Draft {
  const long =
    'La bomba centrífuga de carga P-101A de la unidad de destilación atmosférica 2 no tiene repuesto de sello mecánico doble con barrera de nitrógeno en bodega, y las tres unidades en tránsito de la orden con el proveedor internacional llegan después de la parada programada, por lo que Core recomienda acelerar la entrega, validar la alternativa homologada y confirmar con Mantenimiento si la ventana de la parada puede moverse sin afectar el plan de carga de la refinería durante el cierre de año. '
  const refs = ['EV-88123456789012345678', 'MAT-100301', 'OC-4999', 'D-2291', 'REC-0142', 'MAT-100302', 'MAT-100303', 'OC-4471', 'E-0412', 'MAT-021', 'MAT-140', 'REC-0150']
  return {
    llm: [long, long.slice(0, 220), 'Referencia sin espacios: ' + 'MAT-100301/OC-4999/D-2291/REC-0142/'.repeat(4)],
    rules: ['Stock 0 y ETA posterior a la fecha requerida → Acelerar.'],
    evidence: refs.map((ref, index) => {
      const kind = ref.startsWith('OC') ? 'PURCHASE_ORDER' : ref.startsWith('REC') ? 'RECOMMENDATION' : /^[DE]-/.test(ref) ? 'PLAN' : 'MATERIAL'
      return chip(ref, index % 3 === 0 ? 'Stock físico de la bomba centrífuga principal 0' : index % 3 === 1 ? 'ETA 28 dic' : 'Recomendación', { kind, ref })
    }),
    actions: [{ kind: 'OPEN', label: 'Abrir REC-0142 de la bomba centrífuga P-101A', target: { kind: 'RECOMMENDATION', ref: 'REC-0142' } }],
  }
}

/* ---------- Plantillas por código ---------- */

function materialDraft(code: string): Draft {
  const m = materialsDemo.get(code)
  const transit =
    m.inTransit > 0
      ? `${formatQuantity(m.inTransit, m.unit)} en tránsito${m.inTransitRef ? ` en ${m.inTransitRef}` : ''}${m.eta ? ` con llegada el ${formatCivilDate(m.eta)}` : ''}`
      : 'sin tránsito'
  const action = m.suggestion ? ACTION_LABEL[m.suggestion.action] : null
  const quantity = m.suggestion?.quantity != null ? ` (${formatQuantity(m.suggestion.quantity, m.unit)})` : ''
  const llm = [
    `${m.description} (${m.code}): stock físico ${formatQuantity(m.stockOnHand, m.unit)}, ${transit}. Riesgo ${RISK_META[m.risk].label.toLowerCase()}.`,
    action ? `Core sugiere ${action.toLowerCase()}${quantity}.${m.activeRecommendation ? ` La recomendación abierta es ${m.activeRecommendation.id}.` : ''}` : 'Core no tiene una sugerencia para este material.',
  ]
  const evidence = [chip(m.code, 'Material', { kind: 'MATERIAL', ref: m.code })]
  if (m.inTransitRef) evidence.push(chip(m.inTransitRef, 'Orden', { kind: 'PURCHASE_ORDER', ref: m.inTransitRef }))
  if (m.suggestion?.planRef) evidence.push(chip(m.suggestion.planRef, 'Plan', { kind: 'PLAN', ref: m.suggestion.planRef }))
  if (m.activeRecommendation) evidence.push(chip(m.activeRecommendation.id, 'Recomendación', { kind: 'RECOMMENDATION', ref: m.activeRecommendation.id }))
  const open = m.activeRecommendation
    ? { label: `Abrir ${m.activeRecommendation.id}`, target: { kind: 'RECOMMENDATION', ref: m.activeRecommendation.id } as AssistantTarget }
    : { label: `Abrir ${m.code}`, target: { kind: 'MATERIAL', ref: m.code } as AssistantTarget }
  return {
    llm,
    rules: [`Stock ${m.stockOnHand} y tránsito ${m.inTransit} → ${action ?? 'Sin sugerencia'}.`],
    evidence,
    actions: [{ kind: 'OPEN', ...open }],
  }
}

function orderDraft(id: string): Draft {
  const o = purchaseOrdersDemo.get(id)
  const status = PO_STATUS_LABEL[o.status]
  const delay = o.delayDays != null ? `, con ${o.delayDays} días de atraso` : ''
  const llm = [
    `${o.id}: ${formatQuantity(o.quantity, o.unit)} de ${o.materialCode} con ${o.supplierName}. Estado: ${status.toLowerCase()}${delay}.${o.delayCause ? ` Causa: ${o.delayCause}.` : ''}`,
    `Promesa del ${formatCivilDate(o.promisedDate)}${o.revisedEta ? ` y ETA revisada del ${formatCivilDate(o.revisedEta)}` : ', sin ETA revisada'}.${o.coverage ? ` El stock de ${o.coverage.stockOnHand} se agota ${o.coverage.uncoveredDays} días antes de la recepción.` : ''}`,
  ]
  return {
    llm,
    rules: [`Estado ${status}${o.delayDays != null ? ` · ${o.delayDays} días de atraso frente a la promesa` : ''}.`],
    evidence: [chip(o.id, 'Orden', { kind: 'PURCHASE_ORDER', ref: o.id }), chip(o.materialCode, 'Material', { kind: 'MATERIAL', ref: o.materialCode })],
    actions: [{ kind: 'OPEN', label: `Abrir ${o.id}`, target: { kind: 'PURCHASE_ORDER', ref: o.id } }],
  }
}

function recommendationDraft(id: string): Draft {
  const r = recommendationsDemo.get(id)
  const quantity = r.quantity != null ? `, ${formatQuantity(r.quantity, r.unit)}` : ''
  const llm = [
    `${r.id}: ${ACTION_LABEL[r.action].toLowerCase()} ${r.description} (${r.materialCode})${quantity}. Riesgo ${RISK_META[r.risk].label.toLowerCase()}, estado ${STATUS_LABEL[r.status].toLowerCase()}.`,
    r.reason ?? 'Core no entregó el motivo de esta recomendación.',
  ]
  const evidence = [chip(r.id, 'Recomendación', { kind: 'RECOMMENDATION', ref: r.id }), chip(r.materialCode, 'Material', { kind: 'MATERIAL', ref: r.materialCode })]
  if (r.evidence.inTransitRef) evidence.push(chip(r.evidence.inTransitRef, 'Orden', { kind: 'PURCHASE_ORDER', ref: r.evidence.inTransitRef }))
  return {
    llm,
    rules: [`Stock ${r.evidence.stockOnHand ?? 'sin dato'} y tránsito ${r.evidence.inTransit ?? 'sin dato'} → ${ACTION_LABEL[r.action]}.`],
    evidence,
    actions: [{ kind: 'OPEN', label: `Abrir ${r.id}`, target: { kind: 'RECOMMENDATION', ref: r.id } }],
  }
}

function planDraft(id: string): Draft {
  const p = maintenanceDemo.get(id)
  const short = p.lines.filter((line) => line.shortfall > 0)
  const late = p.lines.filter((line) => line.transitLate)
  const second: string[] = []
  if (short.length) second.push(`Con faltante: ${short.map((line) => `${line.materialCode} (${formatQuantity(line.shortfall, line.unit)})`).join(', ')}.`)
  if (late.length) second.push(`Tránsito que llega tarde: ${late.map((line) => `${line.materialCode}* el ${formatCivilDate(line.transitEta)}`).join(', ')}.`)
  if (!second.length) second.push('Todas las líneas del plan tienen cobertura.')
  const evidence = [chip(p.id, 'Plan', { kind: 'PLAN', ref: p.id })]
  for (const line of p.lines) {
    if (line.shortfall > 0) evidence.push(chip(line.materialCode, `Falta ${line.shortfall}`, { kind: 'MATERIAL', ref: line.materialCode }))
    else if (line.transitLate) evidence.push(chip(line.materialCode, `Llega ${formatCivilDate(line.transitEta)}*`, { kind: 'MATERIAL', ref: line.materialCode }))
  }
  return {
    llm: [
      `${p.id} (${p.title}) se requiere el ${formatCivilDate(p.requiredDate)}, con límite de compra el ${formatCivilDate(p.purchaseDeadline)}. Estado: ${PLAN_STATUS_LABEL[p.status].toLowerCase()}.`,
      ...second,
    ],
    rules: [`${p.shortfallLines} líneas con faltante · requerido el ${formatCivilDate(p.requiredDate)} → ${PLAN_STATUS_LABEL[p.status]}.`],
    evidence: evidence.slice(0, MAX_CHIPS),
    actions: [{ kind: 'OPEN', label: `Abrir plan ${p.id}`, target: { kind: 'PLAN', ref: p.id } }],
  }
}

function lateOrdersDraft(): Draft {
  const late = purchaseOrdersDemo
    .board()
    .columns.flatMap((column) => column.items)
    .filter((item) => item.status === 'LATE')
  if (!late.length) {
    return { llm: ['No hay órdenes atrasadas en el tablero.'], rules: ['0 órdenes con estado Retrasada.'], evidence: [], actions: [] }
  }
  const shown = late.slice(0, MAX_CHIPS)
  const more = late.length > shown.length ? ` Se muestran las primeras ${shown.length}.` : ''
  return {
    llm: [`Hay ${late.length} ${late.length === 1 ? 'orden atrasada' : 'órdenes atrasadas'} en el tablero de compras.${more}`],
    rules: [`${late.length} órdenes con estado Retrasada en el tablero.`],
    evidence: shown.map((item) => chip(item.id, item.materialCode, { kind: 'PURCHASE_ORDER', ref: item.id })),
    actions: [],
  }
}

function build(question: string, contextRef?: AssistantTarget): Draft {
  const found = findCode(question)
  const text = normalize(question)

  if (found?.code === 'MAT-021' && /acelera/.test(text)) return mat021Script()

  if (!found) {
    if (contextRef && /\b(este|esta|ese|esa)\b/.test(text)) return build(`${question} ${contextRef.ref}`)
    if (/(atrasad|retrasad)/.test(text) && /orden/.test(text)) return lateOrdersDraft()
    return {
      llm: ['Para responder con evidencia necesito un material, una orden o un plan.', 'Escribe su código, por ejemplo MAT-021, OC-4471 o D-2291.'],
      rules: ['La pregunta no trae un código de material, orden o plan.'],
      evidence: [],
      actions: [],
    }
  }

  try {
    switch (found.kind) {
      case 'MATERIAL':
        return materialDraft(found.code)
      case 'PURCHASE_ORDER':
        return orderDraft(found.code)
      case 'RECOMMENDATION':
        return recommendationDraft(found.code)
      default:
        return planDraft(found.code)
    }
  } catch (error) {
    if (error instanceof ApiError && error.status === 404) {
      return { llm: [`No encontré ${found.code} en los datos de Core.`], rules: [`${found.code} no existe en los datos de Core.`], evidence: [], actions: [] }
    }
    throw error
  }
}

/* ---------- Servidor simulado ---------- */

export const assistantDemo = {
  status(): AssistantStatus {
    if (demoAssistant.engine === 'DOWN') throw new ApiError(503)
    return { llm: demoAssistant.engine === 'LLM' ? 'ONLINE' : 'OFFLINE' }
  },

  async chat(payload: AssistantQuestion, signal?: AbortSignal): Promise<AssistantAnswer> {
    await wait(signal)
    if (demoAssistant.engine === 'DOWN') throw new ApiError(503)
    const question = payload.question.trim()
    if (!question) throw new ApiError(422, 'Escribe una pregunta.', { fields: { question: 'Escribe una pregunta.' } })
    if (question.length > 500) throw new ApiError(422, 'La pregunta es demasiado larga.', { fields: { question: 'Máximo 500 caracteres.' } })
    const draft = demoAssistant.worst ? worstDraft() : build(question, payload.context)
    answerCounter += 1
    const engine = demoAssistant.engine === 'RULES' ? 'RULES' : 'LLM'
    return {
      id: `ANS-${answerCounter}`,
      engine,
      summary: engine === 'RULES' ? draft.rules : draft.llm,
      evidence: draft.evidence,
      actions: draft.actions,
      asOf: AS_OF,
    }
  },
}
