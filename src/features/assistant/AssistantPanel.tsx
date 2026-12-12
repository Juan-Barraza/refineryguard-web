import { useEffect, useId, useRef } from 'react'
import { Dialog } from '../../shared/components/Dialog'
import { useSession } from '../auth/session'
import { AskForm } from './AskForm'
import { ConnectedAssistantOrb } from './AssistantOrb'
import { useAssistant } from './AssistantProvider'
import { AssistantTurn } from './AssistantTurn'
import { DEMO_SUGGESTIONS } from './demo'
import { EngineChip } from './EngineChip'
import { EngineControl } from './EngineControl'
import { Suggestions } from './Suggestions'
import './assistant.css'

/** Sin sesión de demo no hay preguntas de ejemplo: se sugieren preguntas genéricas, sin códigos inventados. */
const CORE_SUGGESTIONS = ['¿Qué órdenes vienen atrasadas?', '¿Qué materiales piden acción hoy?']

/**
 * Panel del asistente (Figma 12). Se monta sobre el <dialog> compartido: el navegador atrapa el foco,
 * inertiza la pantalla de fondo y Esc cierra. Su estado vive en la URL (`?asistente=1`).
 */
export function AssistantPanel() {
  const { open } = useAssistant()
  if (!open) return null
  return <PanelBody />
}

function PanelBody() {
  const { close, turns, context, engine, announcement, reset } = useAssistant()
  const { session } = useSession()
  const titleId = useId()
  const scroller = useRef<HTMLDivElement>(null)
  const lastTurn = useRef<HTMLElement>(null)
  const shown = useRef(0)

  // Con cada pregunta nueva se baja hasta el inicio de su turno (sin animación si se prefiere menos movimiento).
  useEffect(() => {
    if (turns.length > shown.current) {
      const reduced = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
      lastTurn.current?.scrollIntoView?.({ block: 'start', behavior: reduced ? 'auto' : 'smooth' })
    }
    shown.current = turns.length
  }, [turns.length])

  const base = session?.mode === 'demo' ? [...DEMO_SUGGESTIONS] : CORE_SUGGESTIONS
  const suggestions = [...(context ? [context.suggestion] : []), ...base].slice(0, 3)
  const last = turns[turns.length - 1]
  const needsHelp = last?.state === 'done' && last.answer && last.answer.evidence.length === 0 && last.answer.actions.length === 0

  return (
    <Dialog labelledBy={titleId} onClose={close} className="assistant-panel">
      <div className="assistant">
        <header className="assistant__head">
          <div className="assistant__title">
            <ConnectedAssistantOrb size={46} />
            <h2 id={titleId}>Asistente PrevIA</h2>
          </div>
          <div className="assistant__tools">
            {turns.length > 0 && (
              <button type="button" className="assistant__reset" onClick={reset}>
                Nueva conversación
              </button>
            )}
            <EngineChip engine={engine} />
          </div>
          <button type="button" className="assistant__close" onClick={close} aria-label="Cerrar asistente">
            <span aria-hidden="true">✕</span>
          </button>
        </header>

        <div ref={scroller} className="assistant__scroll">
          {turns.length === 0 ? (
            <div className="assistant__greeting">
              <p className="assistant__hello">Hola, ¿qué quieres revisar?</p>
              <p className="assistant__hint">Pregunta por un material, una orden o un plan y te muestro la evidencia.</p>
              <Suggestions items={suggestions} />
            </div>
          ) : (
            <>
              {turns.map((turn, index) => (
                <AssistantTurn key={turn.id} turn={turn} isLast={index === turns.length - 1} ref={index === turns.length - 1 ? lastTurn : undefined} />
              ))}
              {needsHelp && <Suggestions items={suggestions} label="Prueba con" />}
            </>
          )}
        </div>

        <div className="sr-only" role="status" aria-live="polite">{announcement}</div>

        <footer className="assistant__foot">
          <AskForm />
          {session?.mode === 'demo' && <p className="eyebrow assistant__demo">Modo demo · respuestas de ejemplo</p>}
          <EngineControl />
        </footer>
      </div>
    </Dialog>
  )
}
