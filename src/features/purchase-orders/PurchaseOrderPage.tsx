import { OrderActions } from '../operations/CoreActions'
import { useEffect } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { Skeleton } from '../../shared/components/Skeleton'
import { StateCard, stateKindForStatus } from '../../shared/components/StateCard'
import { isApiError } from '../../shared/errors/ApiError'
import { formatQuantity } from '../../shared/formatters'
import { useSession } from '../auth/session'
import { DemoDataToggle } from '../recommendations/DemoDataToggle'
import { CoverageAlert } from './CoverageAlert'
import { usePurchaseOrder } from './hooks'
import { MilestoneTimeline } from './MilestoneTimeline'
import { OrdersBoard } from './OrdersBoard'
import { PromiseEtaPanel } from './PromiseEtaPanel'
import type { PurchaseOrderDetail } from './types'
import { PO_STATUS_LABEL } from '../../shared/labels'
import './purchase-orders.css'
import { LoadingRegion } from '../../shared/components/LoadingRegion'

function PageSkeleton() {
  return (
    <LoadingRegion label="la orden" minHeight={640} className="po">
      <div className="po-hero" aria-hidden="true">
        <Skeleton width={220} height={14} />
        <Skeleton width={560} height={48} />
        <Skeleton width={420} height={28} radius={999} />
      </div>
      <div className="card po-track" aria-hidden="true">
        <Skeleton height={64} radius={12} />
        <Skeleton height={96} radius={12} />
      </div>
    </LoadingRegion>
  )
}

function Hero({ order }: { order: PurchaseOrderDetail }) {
  const chipLate = order.status === 'LATE'
  return (
    <header className="po-hero">
      <p className="po-hero__eyebrow">05 — Seguimiento de compras</p>
      <h1 className={order.id.length + order.supplierName.length > 44 ? 'is-long' : undefined}>
        <span translate="no">{order.id}</span> · {order.supplierName}
      </h1>
      <p className="po-hero__sub">
        <span>
          <Link to={`/materials/${encodeURIComponent(order.materialCode)}`} className="po-hero__material" translate="no">{order.materialCode}</Link>
          {' · '}{formatQuantity(order.quantity, order.unit)} · responsable {order.owner}
        </span>
        {chipLate ? (
          <span className="po-chip po-chip--LATE po-chip--hero">
            <span aria-hidden="true">▲</span> {PO_STATUS_LABEL.LATE}{order.delayDays != null ? ` ${order.delayDays} ${order.delayDays === 1 ? 'día' : 'días'}` : ''}
          </span>
        ) : (
          <span className={`po-chip po-chip--${order.status} po-chip--hero`}>{PO_STATUS_LABEL[order.status]}</span>
        )}
      </p>
    </header>
  )
}

export function PurchaseOrderPage() {
  const { id = '' } = useParams()
  const navigate = useNavigate()
  const { signOut } = useSession()
  const { data, isPending, error, refetch } = usePurchaseOrder(id)

  const unauthorized = isApiError(error) && error.status === 401
  useEffect(() => {
    if (unauthorized) signOut()
  }, [unauthorized, signOut])

  if (isPending) return <PageSkeleton />

  if (error || !data) {
    const kind = stateKindForStatus(isApiError(error) ? error.status : null)
    return (
      <div className="po">
        <div className="po__state">
          {kind === '401' ? (
            <StateCard kind="401" headingLevel={1} actionLabel="Entrar de nuevo" onAction={signOut} />
          ) : kind === '403' ? (
            <StateCard kind="403" headingLevel={1} primary actionLabel="Ir al Centro de mando" onAction={() => navigate('/dashboard')} />
          ) : kind === '404' ? (
            <StateCard kind="404" headingLevel={1} title={`No encontramos ${id}`} primary actionLabel="Ver todas las órdenes" onAction={() => navigate('/purchase-orders')} secondaryLabel="Ir al Centro de mando" onSecondary={() => navigate('/dashboard')}>
              Puede que ya no exista o que el enlace esté incompleto.
            </StateCard>
          ) : (
            <StateCard kind={kind} headingLevel={1} title="No pudimos cargar la orden" actionLabel="Reintentar" onAction={() => void refetch()} />
          )}
        </div>
      </div>
    )
  }

  const order = data.data

  return (
    <div className="po">
      <Hero order={order} />

      <section className="card po-track" aria-label="Avance de la orden">
        <MilestoneTimeline milestones={order.milestones} />
        <PromiseEtaPanel order={order} />
      </section>

      <CoverageAlert order={order} />
      <OrderActions order={order.core} />

      <OrdersBoard currentId={order.id} />

      <DemoDataToggle />
    </div>
  )
}
