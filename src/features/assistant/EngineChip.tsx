import type { EngineState } from './AssistantProvider'

const META = {
  LLM: { text: 'LLM en línea', tone: 'ok' },
  RULES: { text: 'Sin LLM · reglas de Core', tone: 'warn' },
  DOWN: { text: 'Asistente no disponible', tone: 'down' },
} as const

/** Estado del motor: el color va siempre con texto y punto, nunca solo color. */
export function EngineChip({ engine }: { engine: EngineState }) {
  if (!engine) return null
  const { text, tone } = META[engine]
  return (
    <span className={`status-pill status-pill--${tone}`}>
      <span className="status-pill__dot" aria-hidden="true" />
      {text}
    </span>
  )
}
