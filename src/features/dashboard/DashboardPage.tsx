import { Inbox } from '../operations/CoreActions'
import { type CSSProperties, useEffect, useMemo, useRef } from 'react'
import { Link } from 'react-router-dom'
import { Skeleton } from '../../shared/components/Skeleton'
import { LoadingRegion } from '../../shared/components/LoadingRegion'
import { StateCard, stateKindForStatus } from '../../shared/components/StateCard'
import { isApiError } from '../../shared/errors/ApiError'
import {
  formatBogotaTime,
  formatCopMillions,
  formatInteger,
  formatMonthName,
  formatPercent,
  formatSignedPercent,
} from '../../shared/formatters'
import { ACTION_LABEL, RISK_META } from '../../shared/labels'
import { canVisit, useSession } from '../auth/session'
import { DashboardStageBeams } from './DashboardStageBeams'
import { KpiBentoCard } from './KpiBentoCard'
import { PriorityList } from './PriorityList'
import { RiskMap } from './RiskMap'
import { ServiceRing } from './ServiceRing'
import type { DashboardDto, ServiceClass } from './types'
import { useDashboard } from './useDashboard'
import './dashboard.css'
import './dashboard-ux.css'

const CLASS_ORDER: ServiceClass[] = ['B', 'A', 'C']
const CLASS_LEGEND: Record<ServiceClass, { icon: string; tone: string }> = {
  B: { icon: '▲', tone: 'critico' },
  A: { icon: '◆', tone: 'alerta' },
  C: { icon: '●', tone: 'verde' },
}

function shortfallDetail(byClass: DashboardDto['criticalShortfalls']['byClass']) {
  const parts = CLASS_ORDER.filter((c) => (byClass[c] ?? 0) > 0).map((c) => `${byClass[c]} de clase ${c}`)
  return parts.length ? parts.join(' · ') : 'Sin faltantes por clase'
}

/** Silueta con las mismas rejillas que el panel real (hero, 6 tarjetas, anillo, leyendas, 2 paneles): al llegar los datos nada salta. Sin rayos ni anillos animados. */
function Loading() {
  return (
    <div className="dash">
      <LoadingRegion label="el centro de mando" minHeight={720}>
        <div className="dash-skel" aria-hidden="true">
          <div className="dash__hero">
            <Skeleton width={260} height={32} radius={8} />
            <div className="dash__actions">
              <Skeleton width={128} height={38} radius={10} />
              <Skeleton width={176} height={38} radius={10} />
            </div>
          </div>
          <div className="dash__stage">
            {[0, 1].map((col) => (
              <div className="dash__col" key={col} style={col === 1 ? { gridColumn: 3, gridRow: 1 } : undefined}>
                {[0, 1, 2].map((row) => (
                  <div className="card dash-skel__card" key={row}>
                    <Skeleton width="45%" height={12} radius={6} />
                    <Skeleton width="62%" height={34} radius={8} />
                    <Skeleton width="78%" height={12} radius={6} />
                  </div>
                ))}
              </div>
            ))}
            <div className="dash-skel__ring"><Skeleton width="100%" height="100%" radius={9999} /></div>
          </div>
          <div className="dash__legends"><Skeleton width={480} height={32} radius={16} /></div>
          <div className="dash__panels">
            <div className="card panel dash-skel__panel"><Skeleton width="40%" height={20} radius={6} /><Skeleton height={220} radius={12} /></div>
            <div className="card panel dash-skel__panel"><Skeleton width="40%" height={20} radius={6} /><Skeleton height={220} radius={12} /></div>
          </div>
        </div>
      </LoadingRegion>
    </div>
  )
}

function ErrorState({ status, onRetry, onSignOut }: { status: number | null; onRetry: () => void; onSignOut: () => void }) {
  const forbidden = status === 403
  return (
    <div className="dash dash--state">
      {forbidden ? (
        <StateCard kind="403" headingLevel={1} title="No tienes acceso a este panel" actionLabel="Entrar con otro usuario" onAction={onSignOut} />
      ) : (
        <StateCard kind={stateKindForStatus(status)} headingLevel={1} title="No pudimos cargar el panel" primary actionLabel="Reintentar" onAction={onRetry} />
      )}
    </div>
  )
}

export function DashboardPage() {
  const { session, signOut } = useSession()
  const readRecommendations=canVisit(session,'/recommendations')
  const { data, isPending, isFetching, error, refetch } = useDashboard()

  const stageRef = useRef<HTMLElement>(null)
  const ringRef = useRef<HTMLDivElement>(null)
  const card0Ref = useRef<HTMLElement>(null)
  const card1Ref = useRef<HTMLElement>(null)
  const card2Ref = useRef<HTMLElement>(null)
  const card3Ref = useRef<HTMLElement>(null)
  const card4Ref = useRef<HTMLElement>(null)
  const card5Ref = useRef<HTMLElement>(null)
  const cardRefs = useMemo(
    () => [card0Ref, card1Ref, card2Ref, card3Ref, card4Ref, card5Ref],
    [],
  )

  const unauthorized = isApiError(error) && error.status === 401
  useEffect(() => {
    if (unauthorized) signOut()
  }, [unauthorized, signOut])

  const d = data?.data
  const ringFindings = useMemo(() => {
    if (!d) return []
    const fromPriorities = d.priorities
      .filter((item) => item.action !== 'NONE' || item.risk === 'critical' || item.risk === 'high')
      .slice(0, 4)
      .map((item) => `${item.code} · ${ACTION_LABEL[item.action]} (${RISK_META[item.risk].label.toLowerCase()})`)
    if (fromPriorities.length > 0) return fromPriorities
    if (d.criticalRecommendations.count > 0) {
      return [`${formatInteger(d.criticalRecommendations.count)} recomendaciones críticas pendientes`]
    }
    return []
  }, [d])

  if (isPending) return <Loading />
  if (error || !d) {
    return <ErrorState status={isApiError(error) ? error.status : null} onRetry={() => void refetch()} onSignOut={signOut} />
  }

  const { service } = d
  const capitalDetail = [
    d.capital.changeFraction != null && d.capital.comparedToPeriod
      ? `${formatSignedPercent(d.capital.changeFraction)} vs. ${formatMonthName(d.capital.comparedToPeriod)}`
      : null,
    `${formatInteger(d.materialCount)} materiales`,
  ]
    .filter(Boolean)
    .join(' · ')

  return (
    <div className="dash">
      <header className="dash__hero dash-reveal" style={{ '--reveal-delay': '0ms' } as CSSProperties}>
        <h1>Prioridades del día</h1>
        <div className="dash__actions">
          <button
            type="button"
            className="btn-secondary dash__action-btn"
            onClick={() => void refetch()}
            disabled={isFetching}
          >
            <svg
              width="15"
              height="15"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.8"
              strokeLinecap="round"
              strokeLinejoin="round"
              aria-hidden="true"
              className={isFetching ? 'dash__spin' : undefined}
            >
              <path d="M21 12a9 9 0 1 1-2.64-6.36" />
              <path d="M21 3v6h-6" />
            </svg>
            {isFetching ? 'Actualizando…' : 'Actualizar'}
          </button>
          <Link to={readRecommendations?'/recommendations':'/materials'} className="btn-primary dash__action-btn">
            {readRecommendations?'Ver recomendaciones':'Ver materiales'}
            <svg
              width="15"
              height="15"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.8"
              strokeLinecap="round"
              strokeLinejoin="round"
              aria-hidden="true"
            >
              <path d="M5 12h14" />
              <path d="m13 6 6 6-6 6" />
            </svg>
          </Link>
        </div>
      </header>

      <section ref={stageRef} className="dash__stage" aria-label="Indicadores principales">
        <div className="dash__col">
          <KpiBentoCard
            ref={card0Ref}
            side="left"
            label="Capital inmovilizado"
            prefix="COP"
            value={formatCopMillions(d.capital.cop)}
            detail={capitalDetail}
            revealOrder={1}
          />
          <KpiBentoCard
            ref={card1Ref}
            side="left"
            tone="critical"
            label="Faltantes críticos"
            value={formatInteger(d.criticalShortfalls.count)}
            suffix="materiales / mes"
            detail={shortfallDetail(d.criticalShortfalls.byClass)}
            revealOrder={2}
          />
          <KpiBentoCard
            ref={card2Ref}
            side="left"
            tone="ok"
            label="Órdenes a tiempo"
            value={formatPercent(d.ordersOnTime.rate)}
            detail={`${d.ordersOnTime.onTime} de ${d.ordersOnTime.closed} OC cerradas en ${formatMonthName(d.ordersOnTime.period)}`}
            revealOrder={3}
          />
        </div>

        <ServiceRing
          ref={ringRef}
          service={service.average}
          classes={d.riskByClass}
          findings={ringFindings.length > 0 ? ringFindings : undefined}
          serviceByClass={service.byClass}
        />

        <div className="dash__col">
          <KpiBentoCard
            ref={card3Ref}
            side="right"
            label="Compras abiertas"
            value={formatInteger(d.openPurchases.count)}
            suffix="OC"
            detail={`${formatCopMillions(d.openPurchases.committedCop)} COP comprometidos`}
            revealOrder={1}
          />
          <KpiBentoCard
            ref={card4Ref}
            side="right"
            tone="alert"
            label="Planes D/E en riesgo"
            value={formatInteger(d.maintenancePlansAtRisk.atRisk)}
            suffix={`de ${formatInteger(d.maintenancePlansAtRisk.total)} planes`}
            detail={d.maintenancePlansAtRisk.deadlineWithinDays ? `Fecha límite de compra < ${d.maintenancePlansAtRisk.deadlineWithinDays} días` : 'Necesidad sin cobertura a la fecha requerida'}
            revealOrder={2}
          />
          <KpiBentoCard
            ref={card5Ref}
            side="right"
            tone="gold"
            hasPersistentHover
            label="Recomendaciones críticas"
            badge={d.criticalRecommendations.analyzedAt ? `Análisis ${formatBogotaTime(d.criticalRecommendations.analyzedAt)}` : 'Sin análisis visible'}
            value={formatInteger(d.criticalRecommendations.count)}
            suffix="pendientes"
            detail="Requieren validación o aprobación"
            revealOrder={3}
          />
        </div>

        <DashboardStageBeams
          containerRef={stageRef}
          ringRef={ringRef}
          cardRefs={cardRefs}
        />
      </section>

      <section
        className="dash__legends dash-reveal"
        style={{ '--reveal-delay': '150ms' } as CSSProperties}
        aria-label="Leyenda del anillo y servicio por clase"
      >
        <ul className="legend-strip">
          <li className="legend-strip__ring">
            <span className="legend__line" aria-hidden="true" />
            <span>Anillo: nivel de servicio</span>
          </li>
          {d.riskByClass.map((row) => {
            const meta = CLASS_LEGEND[row.materialClass]
            return (
              <li key={row.materialClass} className={`service-chip service-chip--${row.materialClass}`}>
                <span className={`legend__icon legend__icon--${meta.tone}`} aria-hidden="true">
                  {meta.icon}
                </span>
                <span>Clase {row.materialClass}</span>
                <span className="service-chip__count" title={`${formatInteger(row.total)} materiales`}>
                  {formatInteger(row.total)} mat.
                </span>
                <strong>{formatPercent(service.byClass[row.materialClass])}</strong>
              </li>
            )
          })}
          <li className="service-chip service-chip--none">
            <span>Sin demanda</span>
            <strong>{formatPercent(service.noDemand)}</strong>
          </li>
        </ul>
      </section>

      <section className="dash__panels">
        <RiskMap rows={d.riskByClass} readRecommendations={readRecommendations} />
        <PriorityList readRecommendations={readRecommendations} items={d.priorities} totalCritical={d.criticalRecommendations.count} asOf={d.asOf} />
      </section>
      <Inbox />
    </div>
  )
}
