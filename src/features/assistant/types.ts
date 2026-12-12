/**
 * Formas PROVISIONALES de /api/v1/assistant. Se reemplazan por los tipos generados desde OpenAPI (contracts-v1.0.0).
 * No añadir campos inventados. El resumen, la evidencia, las acciones y el motor los entrega Core: la interfaz
 * solo los muestra como texto plano y traduce `target` a una ruta conocida (ver `links.ts`).
 * Timestamps: ISO con zona.
 */

export type AssistantEngine = 'LLM' | 'RULES'

export type AssistantTargetKind = 'MATERIAL' | 'RECOMMENDATION' | 'PURCHASE_ORDER' | 'PLAN' | 'SUPPLIER'

/** Registro al que apunta una ficha de evidencia o una acción. */
export interface AssistantTarget {
  kind: AssistantTargetKind
  ref: string
}

export interface AssistantQuestion {
  /** Máximo 500 caracteres. */
  question: string
  /** Registro que la persona tiene abierto cuando pregunta. */
  context?: AssistantTarget
}

export interface EvidenceRef {
  /** "EV-881" o el código del registro. */
  id: string
  /** Etiqueta corta: "Stock físico 0". */
  label: string
  target: AssistantTarget
}

export interface AssistantAction {
  kind: 'OPEN'
  /** "Abrir REC-0142". */
  label: string
  target: AssistantTarget
}

export interface AssistantAnswer {
  id: string
  engine: AssistantEngine
  /** Un párrafo por elemento. Texto plano. */
  summary: string[]
  evidence: EvidenceRef[]
  actions: AssistantAction[]
  asOf: string
}

export interface AssistantStatus {
  llm: 'ONLINE' | 'OFFLINE'
}
