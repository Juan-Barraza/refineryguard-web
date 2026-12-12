import { forwardRef, useEffect, useRef, useState, type RefObject } from 'react'
import { Link } from 'react-router-dom'
import { Skeleton } from '../../shared/components/Skeleton'
import { useSession } from '../auth/session'
import { useAssistant, type Turn, type TurnError } from './AssistantProvider'
import { pathForTarget } from './links'
import type { AssistantAnswer, EvidenceRef } from './types'

/** Todo se muestra como texto plano: ni HTML ni markdown, y solo se enlazan los destinos conocidos. */

export function EvidenceChip({ item }: { item: EvidenceRef }) {
  const to = pathForTarget(item.target)
  const body = (
    <>
      <span className="ev-chip__code" translate="no">{item.id}</span>
      <span className="ev-chip__label">{item.label}</span>
      {to && <span className="ev-chip__arrow" aria-hidden="true">↗</span>}
    </>
  )
  // `replace`: la entrada del historial que abrió el panel se sustituye, y «Atrás» vuelve a la pantalla de origen.
  return to ? (
    <Link to={to} replace className="ev-chip">
      {body}
    </Link>
  ) : (
    <span className="ev-chip">{body}</span>
  )
}

function AnswerBlock({ answer, summaryRef }: { answer: AssistantAnswer; summaryRef: RefObject<HTMLDivElement> }) {
  const rules = answer.engine === 'RULES'
  return (
    <div className="answer">
      <div ref={summaryRef} className="answer__summary">
        <p className="answer__eyebrow">{rules ? 'Explicación de reglas · sin LLM' : 'Resumen'}</p>
        {answer.summary.map((paragraph, index) => (
          <p key={index} className="answer__text">
            {paragraph}
          </p>
        ))}
      </div>
      {answer.evidence.length > 0 && (
        <section className="answer__evidence" aria-label="Evidencia">
          <p className="answer__eyebrow">Evidencia</p>
          <ul className="answer__chips">
            {answer.evidence.map((item, index) => (
              <li key={`${item.id}-${index}`}>
                <EvidenceChip item={item} />
              </li>
            ))}
          </ul>
        </section>
      )}
      {rules && (
        <p className="answer__note">El asistente de lenguaje no está disponible. Compras y aprobaciones siguen funcionando.</p>
      )}
    </div>
  )
}

function AnswerActions({ answer, summaryRef }: { answer: AssistantAnswer; summaryRef: RefObject<HTMLDivElement> }) {
  const [copy, setCopy] = useState<'idle' | 'copied' | 'failed'>('idle')
  const timer = useRef<number>()
  useEffect(() => () => window.clearTimeout(timer.current), [])

  async function copySummary() {
    try {
      if (!navigator.clipboard?.writeText) throw new Error('Portapapeles no disponible')
      await navigator.clipboard.writeText(answer.summary.join('\n\n'))
      setCopy('copied')
    } catch {
      // Sin contexto seguro (http): se deja el texto seleccionado para copiarlo a mano.
      const node = summaryRef.current
      if (node) {
        const range = document.createRange()
        range.selectNodeContents(node)
        const selection = window.getSelection()
        selection?.removeAllRanges()
        selection?.addRange(range)
      }
      setCopy('failed')
    }
    window.clearTimeout(timer.current)
    timer.current = window.setTimeout(() => setCopy('idle'), 2000)
  }

  const primary = answer.actions.find((action) => pathForTarget(action.target))
  return (
    <div className="answer-actions">
      <button type="button" className="btn-secondary" onClick={copySummary}>
        Copiar resumen
      </button>
      {primary && (
        <Link to={pathForTarget(primary.target)!} replace className="btn-primary">
          {primary.label}
        </Link>
      )}
      <span className="answer-actions__status" role="status" aria-live="polite">
        {copy === 'copied' ? 'Copiado' : copy === 'failed' ? 'No se pudo copiar' : ''}
      </span>
    </div>
  )
}

const ERROR_COPY: Record<string, { badge: string; title: string; text: string; tone: 'warn' | 'info' | 'danger' }> = {
  cancelled: { badge: '↺', title: 'Pregunta cancelada', text: 'Se cerró el panel antes de que llegara la respuesta.', tone: 'warn' },
  '503': { badge: '503', title: 'El asistente no responde', text: 'Tu pregunta se conserva. Compras y aprobaciones siguen funcionando.', tone: 'warn' },
  '429': { badge: '429', title: 'Muchas preguntas seguidas', text: 'Espera unos segundos y vuelve a intentarlo.', tone: 'warn' },
  '401': { badge: '401', title: 'Tu sesión expiró', text: 'Vuelve a entrar y retomarás esta pantalla con el asistente abierto.', tone: 'info' },
  '403': { badge: '403', title: 'Sin acceso al asistente', text: 'Tu rol no incluye esta función.', tone: 'danger' },
  '0': { badge: '!', title: 'Sin conexión', text: 'No llegamos al servidor. Revisa tu conexión e inténtalo de nuevo.', tone: 'warn' },
  other: { badge: '!', title: 'No pudimos responder', text: 'Inténtalo de nuevo en un momento.', tone: 'warn' },
}

function TurnErrorCard({ turn, error }: { turn: Turn; error: TurnError }) {
  const { retry, busy } = useAssistant()
  const { signOut } = useSession()
  const copy = ERROR_COPY[String(error.status)] ?? ERROR_COPY.other!
  const relogin = error.status === 401
  const canRetry = error.status !== 403 && !relogin
  return (
    <section className={`turn-error turn-error--${copy.tone}`} role="alert">
      <span className="turn-error__badge" aria-hidden="true">{copy.badge}</span>
      <div className="turn-error__body">
        <h3>{copy.title}</h3>
        <p>{copy.text}</p>
      </div>
      {canRetry && (
        <button type="button" className="btn-secondary" onClick={() => retry(turn.id)} disabled={busy}>
          Reintentar
        </button>
      )}
      {relogin && (
        <button type="button" className="btn-secondary" onClick={signOut}>
          Entrar de nuevo
        </button>
      )}
    </section>
  )
}

interface Props {
  turn: Turn
  /** Solo la última respuesta ofrece «Copiar resumen» y la acción principal. */
  isLast: boolean
}

export const AssistantTurn = forwardRef<HTMLElement, Props>(function AssistantTurn({ turn, isLast }, ref) {
  const summaryRef = useRef<HTMLDivElement>(null)
  return (
    <article ref={ref} className="turn" data-turn-id={turn.id}>
      <div className="turn__question">
        <p>{turn.question}</p>
      </div>
      {turn.state === 'pending' && (
        <div className="answer answer--pending" aria-busy="true">
          <p className="answer__eyebrow">Buscando evidencia…</p>
          <Skeleton height={14} width="92%" />
          <Skeleton height={14} width="78%" />
          <Skeleton height={14} width="54%" />
        </div>
      )}
      {turn.state === 'error' && turn.error && <TurnErrorCard turn={turn} error={turn.error} />}
      {turn.state === 'done' && turn.answer && (
        <>
          <AnswerBlock answer={turn.answer} summaryRef={summaryRef} />
          {isLast && <AnswerActions answer={turn.answer} summaryRef={summaryRef} />}
        </>
      )}
    </article>
  )
})
