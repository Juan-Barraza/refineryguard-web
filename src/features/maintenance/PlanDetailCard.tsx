import { Link } from 'react-router-dom'
import { Skeleton } from '../../shared/components/Skeleton'
import { StateCard, stateKindForStatus } from '../../shared/components/StateCard'
import { isApiError } from '../../shared/errors/ApiError'
import { formatCivilDate, formatInteger } from '../../shared/formatters'
import { PlanStatusChip } from './PlanStatusChip'
import type { PlanDetail, PlanLine } from './types'
import { LoadingRegion } from '../../shared/components/LoadingRegion'
import { useOnlineStatus } from '../../shared/hooks/useOnlineStatus'
import { OFFLINE_TITLE, OfflineNote } from '../../shared/components/OfflineNote'

function deadlineNote(plan: PlanDetail): string {
  if (plan.deadlineState === 'OVERDUE') return ' (vencido)'
  if (plan.deadlineState === 'MET') return ' (cumplido)'
  return ''
}

/** «* Llega después de la fecha requerida (ETA 28 dic)». Con varias ETA distintas, se nombra cada material. */
function lateNote(lines: PlanLine[]): string | null {
  const late = lines.filter((line) => line.transitLate)
  if (late.length === 0) return null
  const etas = new Set(late.map((line) => line.transitEta))
  if (etas.size === 1) {
    const eta = late[0]!.transitEta
    return `* Llega después de la fecha requerida${eta ? ` (ETA ${formatCivilDate(eta)})` : ''}`
  }
  return `* Llega después de la fecha requerida (${late.map((line) => `${line.materialCode} ETA ${formatCivilDate(line.transitEta)}`).join(' · ')})`
}

function Table({ plan }: { plan: PlanDetail }) {
  const note = lateNote(plan.lines)
  if (plan.lines.length === 0) return <p className="panel-empty">Este plan aún no tiene materiales</p>
  return (
    <>
      <div className="mt-lines__scroll">
        <table className="mt-lines" aria-label={`Materiales del plan ${plan.id}`}>
          <thead>
            <tr>
              <th scope="col">Material</th>
              <th scope="col" className="is-num">Plan</th>
              <th scope="col" className="is-num">Reserv.</th>
              <th scope="col" className="is-num">Tránsito</th>
              <th scope="col" className="is-num">Falta</th>
            </tr>
          </thead>
          <tbody>
            {plan.lines.map((line) => (
              <tr key={line.materialCode} className="mt-lines__row">
                <th scope="row" className="mt-lines__material" data-label="Material">
                  <Link to={`/materials/${encodeURIComponent(line.materialCode)}`} translate="no">{line.materialCode}</Link>
                  <span title={line.description}>{line.description}</span>
                </th>
                <td className="is-num" data-label="Plan">{formatInteger(line.planned)}</td>
                <td className="is-num" data-label="Reserv.">{formatInteger(line.reserved)}</td>
                <td className={`is-num${line.inTransit > 0 ? ' is-transit' : ''}`} data-label="Tránsito">
                  {formatInteger(line.inTransit)}{line.transitLate ? <span aria-hidden="true">*</span> : null}
                  {line.transitLate && <span className="sr-only"> (llega después de la fecha requerida)</span>}
                </td>
                <td className={`is-num${line.shortfall > 0 ? ' is-short' : ''}`} data-label="Falta">{formatInteger(line.shortfall)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {note && <p className="mt-lines__note">{note}</p>}
    </>
  )
}

interface Props {
  /** null = ningún plan elegido (mes sin planes). */
  planId: string | null
  plan: PlanDetail | undefined
  pending: boolean
  error: unknown
  onRetry: () => void
  canCancel: boolean
  cancelling: boolean
  onCancel: () => void
}

export function PlanDetailCard({ planId, plan, pending, error, onRetry, canCancel, cancelling, onCancel }: Props) {
  const online = useOnlineStatus()
  if (!planId) {
    return (
      <section className="card mt-detail" id="plan-detail" aria-label="Detalle del plan">
        <p className="panel-empty">Elige un plan en el calendario para ver sus materiales.</p>
      </section>
    )
  }
  if (pending) {
    return (
      <section className="card mt-detail" id="plan-detail" aria-label="Detalle del plan">
        <LoadingRegion label="el plan" minHeight={260}>
          <Skeleton width={260} height={26} /><Skeleton width={320} height={16} />
          <Skeleton height={44} /><Skeleton height={44} /><Skeleton height={44} />
        </LoadingRegion>
      </section>
    )
  }
  if (error || !plan) {
    const status = isApiError(error) ? error.status : null
    return (
      <section className="card mt-detail" id="plan-detail" aria-label="Detalle del plan">
        {status === 404 ? (
          <p className="panel-empty" role="status">No encontramos el plan {planId}</p>
        ) : (
          <StateCard kind={stateKindForStatus(status)} title="No pudimos cargar el plan" actionLabel="Reintentar" onAction={onRetry} />
        )}
      </section>
    )
  }

  const cancelled = plan.status === 'CANCELLED'
  return (
    <section className="card mt-detail" id="plan-detail" aria-labelledby="plan-detail-title">
      <header className="mt-detail__head">
        <div className="mt-detail__title">
          <h2 id="plan-detail-title" className="detail-card__title">Plan <span translate="no">{plan.id}</span> · {plan.title}</h2>
          <p className="mt-detail__sub">
            Requerido {formatCivilDate(plan.requiredDate)} · límite de compra {formatCivilDate(plan.purchaseDeadline)}{deadlineNote(plan)}
          </p>
        </div>
        <div className="mt-detail__side">
          <PlanStatusChip status={plan.status} />
          {canCancel && !cancelled && (
            <button type="button" className="btn-secondary mt-detail__cancel" onClick={onCancel} aria-expanded={cancelling} disabled={!online} title={online ? undefined : OFFLINE_TITLE}>Cancelar plan</button>
          )}
        </div>
      </header>
      <Table plan={plan} />
    </section>
  )
}
