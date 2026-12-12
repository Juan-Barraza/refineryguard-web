import { Skeleton } from '../../shared/components/Skeleton'
import { formatQuantity, pluralize } from '../../shared/formatters'
import { useCancellationImpact } from './hooks'
import type { CancellationImpact } from './types'
import { useOnlineStatus } from '../../shared/hooks/useOnlineStatus'
import { OFFLINE_TITLE, OfflineNote } from '../../shared/components/OfflineNote'

interface Props {
  planId: string
  onKeep: () => void
  onConfirm: () => void
}

function Rows({ impact }: { impact: CancellationImpact }) {
  const { linkedOrders, releasedReservations, affectedRecommendations } = impact
  if (linkedOrders.length === 0 && releasedReservations.length === 0 && affectedRecommendations.length === 0) {
    return <p className="mt-impact__none">Cancelar este plan no afecta órdenes ni reservas.</p>
  }
  return (
    <dl className="mt-impact__rows">
      <div>
        <dt>{pluralize(linkedOrders.length, 'OC vinculada', 'OC vinculadas')}</dt>
        <dd>
          {linkedOrders.length === 0 ? 'Ninguna' : linkedOrders.map((order) => (
            <span key={order.id}><span translate="no">{order.id}</span> · {order.supplierName} · {formatQuantity(order.quantity, order.unit)}</span>
          ))}
        </dd>
      </div>
      <div>
        <dt>Reservas que se liberan</dt>
        <dd>
          {releasedReservations.length === 0 ? 'Ninguna' : (
            <span>
              {releasedReservations.length} {pluralize(releasedReservations.length, 'línea', 'líneas')} · <span translate="no">{releasedReservations.map((r) => r.materialCode).join(', ')}</span>
            </span>
          )}
        </dd>
      </div>
      <div>
        <dt>{pluralize(affectedRecommendations.length, 'Recomendación afectada', 'Recomendaciones afectadas')}</dt>
        <dd>
          {affectedRecommendations.length === 0 ? 'Ninguna' : affectedRecommendations.map((rec) => (
            <span key={rec.id}><span translate="no">{rec.id}</span> pasará a «{rec.newAction}»</span>
          ))}
        </dd>
      </div>
    </dl>
  )
}

/** Tarjeta roja de impacto que Core calcula. «Cancelar plan (motivo)» abre el diálogo con motivo obligatorio. */
export function CancelImpactPanel({ planId, onKeep, onConfirm }: Props) {
  const { data, isPending, error, refetch } = useCancellationImpact(planId, true)
  const impact = data?.data
  const online = useOnlineStatus()

  return (
    <section className="mt-impact" aria-labelledby="impact-title" aria-busy={isPending}>
      <header className="mt-impact__head">
        <span className="mt-impact__icon" aria-hidden="true">!</span>
        <h2 id="impact-title">¿Cancelar el plan <span translate="no">{planId}</span>?</h2>
      </header>
      {isPending ? (
        <div className="mt-impact__rows" aria-hidden="true"><Skeleton height={40} /><Skeleton height={40} /><Skeleton height={40} /></div>
      ) : error || !impact ? (
        <div className="mt-impact__error" role="alert">
          <p><strong>No pudimos calcular el impacto.</strong> Sin esa cifra no conviene cancelar.</p>
          <button type="button" className="btn-secondary" onClick={() => void refetch()}>Reintentar</button>
        </div>
      ) : (
        <Rows impact={impact} />
      )}
      <div className="mt-impact__actions">
        <button type="button" className="btn-secondary" onClick={onKeep}>Mantener plan</button>
        <button type="button" className="btn-danger" onClick={onConfirm} disabled={!impact || !online} title={online ? undefined : OFFLINE_TITLE}>Cancelar plan (motivo)</button>
      </div>
    </section>
  )
}
