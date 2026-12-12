import { formatBogotaDateTime, shortName } from '../../shared/formatters'
import { useSession } from '../auth/session'
import { CheckIcon } from '../../shared/components/icons'
import type { FlowStep } from './types'

function Marker({ state }: { state: FlowStep['state'] }) {
  return (
    <span className={`flow-marker flow-marker--${state}`} aria-hidden="true">
      {state === 'done' && <CheckIcon size={12} />}
      {state === 'current' && <span className="flow-marker__dot" />}
      {state === 'skipped' && <span className="flow-marker__dash" />}
      {state === 'rejected' && '×'}
    </span>
  )
}

const STATE_TEXT: Record<FlowStep['state'], string> = {
  done: 'Completado',
  current: 'En curso',
  skipped: 'No aplica',
  waiting: 'En espera',
  rejected: 'Rechazado',
}

export function ApprovalFlow({ steps, version }: { steps: FlowStep[]; version: number }) {
  const { session } = useSession()

  function describe(step: FlowStep): string {
    const mine = Boolean(session && step.actorRole === session.role && shortName(session.name) === step.actor)
    const showRole = Boolean(step.actorRole) && (mine || (step.key === 'approval' && step.state === 'done'))
    const who = `${mine ? 'Tú · ' : ''}${step.actor}${showRole ? ` (${step.actorRole})` : ''}`
    return step.note ? `${who} · ${step.note}` : who
  }

  return (
    <section className="card detail-card" aria-labelledby="flow-title">
      <header className="detail-card__head">
        <h2 id="flow-title" className="detail-card__title">Flujo de aprobación</h2>
        <span className="tag tag--gold">v{version}</span>
      </header>
      <ol className="flow">
        {steps.map((step) => (
          <li key={step.key} className={`flow__step flow__step--${step.state}`}>
            <Marker state={step.state} />
            <div className="flow__body">
              <p className="flow__label">
                {step.label}
                <span className="sr-only"> — {STATE_TEXT[step.state]}</span>
              </p>
              <p className="flow__who">{describe(step)}</p>
            </div>
            <span className={`flow__when${step.at ? '' : ' flow__when--tag'}`}>
              {step.at ? formatBogotaDateTime(step.at) : step.tag}
            </span>
          </li>
        ))}
      </ol>
    </section>
  )
}
