import type { AssistantTarget, AssistantTargetKind } from './types'

/** Parámetro de la URL que abre el panel: así «Atrás» lo cierra y los filtros de la pantalla de fondo se conservan. */
export const ASSISTANT_PARAM = 'asistente'

const KINDS: ReadonlyArray<AssistantTargetKind> = ['MATERIAL', 'RECOMMENDATION', 'PURCHASE_ORDER', 'PLAN', 'SUPPLIER']

/**
 * Ruta interna de un destino. Solo existen estas cinco: lo que llegue de Core con otro `kind`
 * (o con una referencia vacía) no se enlaza, así un LLM no puede colar enlaces externos.
 */
export function pathForTarget(target: AssistantTarget): string | null {
  if (!target || !KINDS.includes(target.kind)) return null
  const ref = typeof target.ref === 'string' ? target.ref.trim() : ''
  if (!ref) return null
  const encoded = encodeURIComponent(ref)
  switch (target.kind) {
    case 'MATERIAL':
      return `/materials/${encoded}`
    case 'RECOMMENDATION':
      return `/recommendations/${encoded}`
    case 'PURCHASE_ORDER':
      return `/purchase-orders/${encoded}`
    case 'PLAN':
      return `/maintenance?plan=${encoded}`
    case 'SUPPLIER':
      return `/purchase-orders?view=list&supplier=${encoded}`
  }
}

export interface AssistantContext {
  target: AssistantTarget
  /** Pregunta sugerida sobre el registro abierto. */
  suggestion: string
}

/** Contexto de la pantalla abierta: solo los detalles de un registro lo tienen. */
export function contextFromLocation(pathname: string, search: string): AssistantContext | null {
  const detail = /^\/(materials|recommendations|purchase-orders)\/([^/]+)\/?$/.exec(pathname)
  if (detail) {
    let ref: string
    try {
      ref = decodeURIComponent(detail[2]!)
    } catch {
      return null
    }
    if (detail[1] === 'materials') return { target: { kind: 'MATERIAL', ref }, suggestion: `¿Qué riesgo tiene ${ref}?` }
    if (detail[1] === 'recommendations') return { target: { kind: 'RECOMMENDATION', ref }, suggestion: `¿Por qué se propone ${ref}?` }
    return { target: { kind: 'PURCHASE_ORDER', ref }, suggestion: `¿Cómo va la orden ${ref}?` }
  }
  if (pathname === '/maintenance') {
    const plan = new URLSearchParams(search).get('plan')?.trim()
    if (plan) return { target: { kind: 'PLAN', ref: plan }, suggestion: `¿Qué le falta al plan ${plan}?` }
  }
  return null
}

/** Misma URL con el panel abierto (conserva ruta, filtros y ancla). */
export function searchWithAssistant(search: string): string {
  const params = new URLSearchParams(search)
  params.set(ASSISTANT_PARAM, '1')
  return `?${params.toString()}`
}

/** Misma URL sin el parámetro del panel. Devuelve '' si no quedan parámetros. */
export function searchWithoutAssistant(search: string): string {
  const params = new URLSearchParams(search)
  params.delete(ASSISTANT_PARAM)
  const rest = params.toString()
  return rest ? `?${rest}` : ''
}

export function isAssistantOpen(search: string): boolean {
  return new URLSearchParams(search).get(ASSISTANT_PARAM) === '1'
}
