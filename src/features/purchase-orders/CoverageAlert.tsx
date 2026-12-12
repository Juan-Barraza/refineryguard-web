import { useState } from 'react'
import { useToast } from '../../shared/components/Toast'
import { formatInteger, formatDays } from '../../shared/formatters'
import { useSession } from '../auth/session'
import { useUndoOrderEvent } from './hooks'
import { OrderActionDialog } from './OrderActionDialog'
import { canActOnOrder } from './permissions'
import type { OrderEventKind, PurchaseOrderDetail } from './types'
import { useOnlineStatus } from '../../shared/hooks/useOnlineStatus'
import { OFFLINE_TITLE, OfflineNote } from '../../shared/components/OfflineNote'

const DONE_MESSAGE: Record<OrderEventKind, (id: string) => string> = {
  evidence: (id) => `Evidencia registrada en ${id}.`,
  alternative: (id) => `Solicitud de alternativa homologada creada para ${id}.`,
  expedite: (id) => `Solicitud de entrega anticipada enviada para ${id}.`,
}

/** Solo se dibuja si Core trae `coverage`. Las tres acciones son de Compras y Planeación. */
export function CoverageAlert({ order }: { order: PurchaseOrderDetail }) {
  const { session, signOut } = useSession()
  const { show } = useToast()
  const undo = useUndoOrderEvent(order.id)
  const [open, setOpen] = useState<OrderEventKind | null>(null)
  const online = useOnlineStatus()
  const offlineTitle = online ? undefined : OFFLINE_TITLE
  const { coverage } = order
  if (!coverage) return null

  const canAct = Boolean(session && canActOnOrder(session.role))
  const stock = coverage.stockOnHand === 0 ? 'ya está en 0' : `es ${formatInteger(coverage.stockOnHand)}`

  function done(kind: OrderEventKind) {
    setOpen(null)
    const message = DONE_MESSAGE[kind](order.id)
    show(session?.mode === 'demo' ? { message, actionLabel: 'Deshacer', onAction: undo, duration: 5000 } : { message, duration: 5000 })
  }

  return (
    <section className="po-alert" aria-labelledby="po-alert-title">
      <span className="po-alert__icon" aria-hidden="true">▲</span>
      <div className="po-alert__body">
        <h2 id="po-alert-title">
          El stock físico {stock}: la planta queda {formatDays(coverage.uncoveredDays)} sin cobertura antes de la recepción
        </h2>
        <p>Contingencia permitida: entrega anticipada o alternativa homologada. Cambiar de proveedor requiere aprobación.</p>
      </div>
      {canAct && (
        <div className="po-alert__actions">
          <button type="button" className="btn-secondary" disabled={!online} title={offlineTitle} onClick={() => setOpen('evidence')}>Registrar evidencia</button>
          <button type="button" className="btn-secondary po-alert__alt" disabled={!online} title={offlineTitle} onClick={() => setOpen('alternative')}>Alternativa homologada</button>
          <button type="button" className="btn-primary" disabled={!online} title={offlineTitle} onClick={() => setOpen('expedite')}>Gestionar entrega anticipada</button>
          <OfflineNote text="Necesitas conexión para gestionar la orden." />
        </div>
      )}
      {open && <OrderActionDialog kind={open} order={order} onClose={() => setOpen(null)} onDone={done} onSignOut={signOut} />}
    </section>
  )
}
