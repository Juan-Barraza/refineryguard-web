import { useEffect } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { Skeleton } from '../../shared/components/Skeleton'
import { StateCard, stateKindForStatus } from '../../shared/components/StateCard'
import { isApiError } from '../../shared/errors/ApiError'
import { formatPercent } from '../../shared/formatters'
import { useSession } from '../auth/session'
import { DemoDataToggle } from '../recommendations/DemoDataToggle'
import { AssumptionChips, ScenarioBadge } from './AssumptionChips'
import { useSimulation } from './hooks'
import { MaterialServiceList } from './MaterialServiceList'
import { PolicyComparison } from './PolicyComparison'
import { PolicyReviewCard } from './PolicyReviewCard'
import { ServiceBandChart } from './ServiceBandChart'
import type { SimulationDetail } from './types'
import './simulations.css'
import { LoadingRegion } from '../../shared/components/LoadingRegion'

function Hero({ children }: { children?: React.ReactNode }) {
  return (
    <header className="sim-hero">
      <p className="sim-hero__eyebrow">04 — Laboratorio de políticas</p>
      <h1>Referencia frente a candidata</h1>
      <p className="sim-hero__lead">Mismos supuestos, dos políticas. Resultado simulado, no ahorro real.</p>
      {children}
    </header>
  )
}

function PageSkeleton() {
  return (
    <LoadingRegion label="la simulación" minHeight={640} className="sim">
      <div className="sim-hero" aria-hidden="true">
        <Skeleton width={220} height={14} />
        <Skeleton width={520} height={48} />
        <Skeleton width={420} height={20} />
        <Skeleton width={620} height={60} radius={16} />
      </div>
      <div className="sim-compare sim-compare--skeleton" aria-hidden="true">
        <div className="card sim-card"><Skeleton height={300} radius={12} /></div>
        <div />
        <div className="card sim-card"><Skeleton height={300} radius={12} /></div>
      </div>
    </LoadingRegion>
  )
}

function RunningBanner({ simulation }: { simulation: SimulationDetail }) {
  const percent = simulation.progress == null ? null : Math.round(simulation.progress * 100)
  return (
    <div className="analysis-banner sim-running" role="status" aria-live="polite">
      <span className="analysis-banner__chip">En curso</span>
      <p className="analysis-banner__text"><span translate="no">{simulation.id}</span> · simulando las dos políticas</p>
      <div className="analysis-banner__track" role="progressbar" aria-label="Avance de la simulación" aria-valuemin={0} aria-valuemax={100} aria-valuenow={percent ?? undefined}>
        <span className="analysis-banner__bar" style={{ width: `${percent ?? 8}%` }} />
      </div>
      <span className="analysis-banner__percent">{simulation.progress == null ? '…' : formatPercent(simulation.progress)}</span>
    </div>
  )
}

export function SimulationPage() {
  const { id = '' } = useParams()
  const navigate = useNavigate()
  const { signOut } = useSession()
  const { data, isPending, error, refetch } = useSimulation(id)

  const unauthorized = isApiError(error) && error.status === 401
  useEffect(() => {
    if (unauthorized) signOut()
  }, [unauthorized, signOut])

  if (isPending) return <PageSkeleton />

  if (error || !data) {
    const kind = stateKindForStatus(isApiError(error) ? error.status : null)
    return (
      <div className="sim">
        <div className="sim__state">
          {kind === '401' ? (
            <StateCard kind="401" headingLevel={1} actionLabel="Entrar de nuevo" onAction={signOut} />
          ) : kind === '403' ? (
            <StateCard kind="403" headingLevel={1} primary actionLabel="Ir al Centro de mando" onAction={() => navigate('/dashboard')} />
          ) : kind === '404' ? (
            <StateCard kind="404" headingLevel={1} title={`No encontramos ${id}`} primary actionLabel="Ver la última simulación" onAction={() => navigate('/simulations')} secondaryLabel="Ir al Centro de mando" onSecondary={() => navigate('/dashboard')}>
              Puede que ya no exista o que el enlace esté incompleto.
            </StateCard>
          ) : (
            <StateCard kind={kind} headingLevel={1} title="No pudimos cargar la simulación" actionLabel="Reintentar" onAction={() => void refetch()} />
          )}
        </div>
      </div>
    )
  }

  const simulation = data.data

  if (simulation.status === 'FAILED') {
    return (
      <div className="sim">
        <div className="sim__state">
          <StateCard kind="error" headingLevel={1} title="La simulación no terminó" actionLabel="Ver la última terminada" onAction={() => navigate('/simulations')}>
            <span translate="no">{simulation.id}</span> se detuvo antes de entregar resultados. Los datos de Core no cambiaron.
          </StateCard>
        </div>
      </div>
    )
  }

  const running = simulation.status === 'RUNNING'

  return (
    <div className="sim">
      <Hero>
        <AssumptionChips assumptions={simulation.assumptions} />
        {running ? <RunningBanner simulation={simulation} /> : <ScenarioBadge id={simulation.id} finishedAt={simulation.finishedAt} />}
      </Hero>

      {running ? (
        <div className="sim-compare sim-compare--skeleton" aria-busy="true">
          <div className="card sim-card"><Skeleton height={300} radius={12} /></div>
          <div />
          <div className="card sim-card"><Skeleton height={300} radius={12} /></div>
        </div>
      ) : (
        <>
          <PolicyComparison reference={simulation.reference} candidate={simulation.candidate} delta={simulation.delta} />
          <ServiceBandChart monthly={simulation.monthly} />
        </>
      )}

      <div className="sim-bottom">
        {running ? (
          <>
            <section className="card detail-card sim-materials"><Skeleton height={160} radius={12} /></section>
            <PolicyReviewCard simulation={simulation} disabled />
          </>
        ) : (
          <>
            <MaterialServiceList items={simulation.byMaterial} />
            <PolicyReviewCard simulation={simulation} disabled={false} />
          </>
        )}
      </div>

      <DemoDataToggle />
    </div>
  )
}
