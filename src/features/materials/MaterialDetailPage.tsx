import { useEffect } from 'react'
import { Link, useLocation, useNavigate, useParams } from 'react-router-dom'
import { Skeleton } from '../../shared/components/Skeleton'
import { StateCard, stateKindForStatus } from '../../shared/components/StateCard'
import { isApiError } from '../../shared/errors/ApiError'
import { ACTION_LABEL } from '../../shared/labels'
import { useSession } from '../auth/session'
import { DemoDataToggle } from '../recommendations/DemoDataToggle'
import { DemandForecastChart } from './DemandForecastChart'
import { useMaterial } from './hooks'
import { PositionCard, StockCard, TransitCard } from './StockCards'
import { LeadTimePanel, OpenOrdersPanel } from './SupplierPanels'
import './materials.css'
import { LoadingRegion } from '../../shared/components/LoadingRegion'
import { OPEN_COMMAND_SEARCH_EVENT } from '../command-search/useCommandSearch'

function DetailSkeleton() {
  return (
    <LoadingRegion label="el material" minHeight={640} className="mats mats--detail">
      <div className="mat-hero" aria-hidden="true">
        <Skeleton width={180} height={14} />
        <Skeleton width={480} height={44} />
        <Skeleton width={360} height={28} radius={999} />
      </div>
      <div className="mat-cards" aria-hidden="true">
        {[0, 1, 2].map((i) => (
          <div className="card mat-card" key={i}><Skeleton width={120} height={14} /><Skeleton width={80} height={56} /><Skeleton width={180} height={14} /></div>
        ))}
      </div>
    </LoadingRegion>
  )
}

export function MaterialDetailPage() {
  const { code = '' } = useParams()
  const location = useLocation()
  const navigate = useNavigate()
  const backSearch = (location.state as { backSearch?: string } | null)?.backSearch ?? ''
  const { signOut } = useSession()
  const { data, isPending, error, refetch } = useMaterial(code)

  // 401: se cierra la sesión y el login devuelve a esta ruta.
  const unauthorized = isApiError(error) && error.status === 401
  useEffect(() => {
    if (unauthorized) signOut()
  }, [unauthorized, signOut])

  if (isPending) return <DetailSkeleton />

  if (error || !data) {
    const status = isApiError(error) ? error.status : null
    const kind = stateKindForStatus(status)
    return (
      <div className="mats mats--detail">
        <div className="mats__state">
          {kind === '401' ? (
            <StateCard kind="401" headingLevel={1} actionLabel="Entrar de nuevo" onAction={signOut} />
          ) : kind === '403' ? (
            <StateCard kind="403" headingLevel={1} primary actionLabel="Ir al Centro de mando" onAction={() => navigate('/dashboard')} />
          ) : kind === '404' ? (
            <StateCard kind="404" headingLevel={1} title={`No encontramos ${code}`} primary actionLabel="Volver al catálogo" onAction={() => navigate(`/materials${backSearch}`)} secondaryLabel="Buscar material" onSecondary={() => window.dispatchEvent(new Event(OPEN_COMMAND_SEARCH_EVENT))}>
              Puede que ya no exista o que el enlace esté incompleto.
            </StateCard>
          ) : (
            <StateCard kind={kind} headingLevel={1} title="No pudimos cargar el material" actionLabel="Reintentar" onAction={() => void refetch()} />
          )}
        </div>
      </div>
    )
  }

  const material = data.data
  const active = material.activeRecommendation

  return (
    <div className="mats mats--detail">
      <header className="mat-hero">
        <nav aria-label="Ruta" className="breadcrumb">
          <Link to={`/materials${backSearch}`}>Materiales</Link>
          <span aria-hidden="true">/</span>
          <span className="breadcrumb__current" aria-current="page" translate="no">{material.code}</span>
        </nav>
        <h1 className={material.description.length > 48 ? 'is-long' : undefined}>{material.description}</h1>
        <p className="mat-hero__chips">
          <span className="meta-chip">Clase {material.materialClass}</span>
          <span className="meta-chip">Unidad · {material.unit}</span>
          {active && (
            <Link to={`/recommendations/${encodeURIComponent(active.id)}`} className="rec-link">
              Recomendación activa: {ACTION_LABEL[active.action]} → {active.id}
            </Link>
          )}
        </p>
      </header>

      <div className="mat-cards">
        <StockCard material={material} />
        <PositionCard material={material} />
        <TransitCard material={material} />
      </div>

      <DemandForecastChart material={material} />
      {material.indicators && (material.indicators.forecast || material.indicators.risk != null) && (
        <p className="card detail-card">Demanda mensual estimada · {material.indicators.forecast?.monthly_mean ?? '—'} {material.unit} · Riesgo de faltante · {material.indicators.risk == null ? '—' : (100*material.indicators.risk).toFixed(1)+'%'}</p>
      )}

      <div className="mat-panels">
        <LeadTimePanel leadTime={material.leadTime} />
        <OpenOrdersPanel orders={material.openOrders} />
      </div>

      <DemoDataToggle />
    </div>
  )
}
