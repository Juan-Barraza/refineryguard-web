import { useEffect, useMemo } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import { StateCard, stateKindForStatus } from '../../shared/components/StateCard'
import { Skeleton } from '../../shared/components/Skeleton'
import { isApiError } from '../../shared/errors/ApiError'
import { formatInteger } from '../../shared/formatters'
import { useDebouncedSearch } from '../../shared/hooks/useDebouncedSearch'
import type { ActionType, MaterialClass } from '../../shared/types/domain'
import { useSession } from '../auth/session'
import { ActionSummary } from './ActionSummary'
import { AnalysisBanner } from './AnalysisBanner'
import { DemoControls } from './DemoControls'
import { DemoDataToggle } from './DemoDataToggle'
import { hasActiveFilters, parseQuery, toParams } from './filters'
import { useAnalysisJob, useRecommendations } from './hooks'
import { Pagination } from '../../shared/components/Pagination'
import { RecFilters } from './RecFilters'
import { RecTable, RecTableSkeleton } from './RecTable'
import type { RecommendationQuery } from './types'
import './recommendations.css'
import { LoadingRegion } from '../../shared/components/LoadingRegion'
import { useOnlineStatus } from '../../shared/hooks/useOnlineStatus'

function Hero() {
  return (
    <section className="recs__hero">
      <p className="recs__eyebrow">02 — Centro de recomendaciones</p>
      <h1>Qué comprar, acelerar o revisar</h1>
      <p className="recs__lead">Cada acción con cantidad, fecha, riesgo y responsable.</p>
    </section>
  )
}

function ageLabel(since: number): string {
  const minutes = Math.max(1, Math.round((Date.now() - since) / 60000))
  return minutes < 60 ? `${minutes} min` : `${Math.round(minutes / 60)} h`
}

export function RecommendationsPage() {
  const [params, setParams] = useSearchParams()
  const query = useMemo(() => parseQuery(params), [params])
  const navigate = useNavigate()
  const { session, signOut } = useSession()
  const { data, isPending, isError, error, refetch, isFetching, isPlaceholderData, dataUpdatedAt } = useRecommendations(query)
  const analysis = useAnalysisJob()

  function update(patch: Partial<RecommendationQuery>, replace = false) {
    setParams(toParams({ ...query, page: 1, ...patch }), { replace })
  }

  // La búsqueda se escribe sin recargar la URL a cada tecla.
  const [search, setSearch, resetSearch] = useDebouncedSearch(query.q, (q) => update({ q }, true))

  const riskValue = query.risk?.join(',') ?? ''
  const result = data?.data
  const failed = isError && !result
  const stale = Boolean(result) && (isError || result?.freshness === 'stale')

  // 401: se cierra la sesión y el login devuelve a esta URL con sus filtros.
  const unauthorized = isApiError(error) && error.status === 401
  useEffect(() => {
    if (unauthorized) signOut()
  }, [unauthorized, signOut])
  const filtered = hasActiveFilters(query)
  const online = useOnlineStatus()
  const canSimulate = session?.mode==='demo' || session?.permissions?.includes('policy:simulate')
  const canRunAnalysis = canSimulate && online && analysis.phase !== 'running'

  function clearFilters() {
    resetSearch()
    setParams(new URLSearchParams())
  }

  if (isPending && !result) {
    return (
      <div className="recs">
        <Hero />
        <LoadingRegion label="las recomendaciones" minHeight={640}>
          <div className="action-summary" aria-hidden="true">
            {Array.from({ length: 5 }, (_, i) => (
              <div className="card action-card" key={i}><Skeleton width={48} height={32} /><Skeleton width={96} height={14} /></div>
            ))}
          </div>
          <div className="recs__tablezone"><RecTableSkeleton /></div>
        </LoadingRegion>
      </div>
    )
  }

  if (failed) {
    const status = isApiError(error) ? error.status : null
    const kind = stateKindForStatus(status)
    return (
      <div className="recs">
        <Hero />
        <div className="recs__state">
          {kind === '401' ? (
            <StateCard kind="401" actionLabel="Entrar de nuevo" onAction={signOut} />
          ) : kind === '403' ? (
            <StateCard kind="403" primary actionLabel="Ir al Centro de mando" onAction={() => navigate('/dashboard')} />
          ) : (
            <StateCard kind={kind} title="No pudimos cargar las recomendaciones" actionLabel="Reintentar" onAction={() => void refetch()} />
          )}
        </div>
      </div>
    )
  }

  const page = result!
  const needle = query.q

  return (
    <div className="recs">
      <Hero />

      <ActionSummary summary={page.summary.byAction} active={query.action} onSelect={(action: ActionType | undefined) => update({ action })} />

      <RecFilters
        materialClass={query.materialClass}
        onClass={(value: MaterialClass | undefined) => update({ materialClass: value })}
        search={search}
        onSearch={setSearch}
        risk={riskValue}
        onRisk={(value) => update({ risk: value ? (value.split(',') as RecommendationQuery['risk']) : undefined })}
        analysisRunning={!canSimulate || analysis.phase === 'running'}
        onRunAnalysis={analysis.run}
      />

      <AnalysisBanner
        phase={analysis.phase}
        job={analysis.job}
        jobId={analysis.jobId}
        requestFailed={analysis.requestFailed}
        onRetry={analysis.run}
      />

      <div className="recs__tablezone">
        {stale && (
          <p className="stale-badge" role="status">
            Datos de hace {ageLabel(isError ? dataUpdatedAt : new Date(result!.asOf).getTime())} ·{' '}
            <button type="button" onClick={() => void refetch()}>Reintentar</button>
          </p>
        )}
        {page.items.length === 0 ? (
          <div className="recs__state">
            {filtered ? (
              <StateCard
                kind="filtered"
                title="Sin coincidencias"
                primary
                actionLabel="Limpiar filtros"
                onAction={clearFilters}
              >
                {needle
                  ? `Ningún material coincide con «${needle}». Prueba otra búsqueda o limpia los filtros.`
                  : 'Ninguna recomendación coincide con los filtros. Limpia los filtros para ver todas.'}
              </StateCard>
            ) : (
              <StateCard
                kind="empty"
                title="No hay recomendaciones pendientes"
                primary={canRunAnalysis}
                actionLabel={canRunAnalysis ? 'Ejecutar análisis' : 'Ver catálogo'}
                onAction={canRunAnalysis ? analysis.run : () => navigate('/materials')}
                secondaryLabel={canRunAnalysis ? 'Ver catálogo' : undefined}
                onSecondary={canRunAnalysis ? () => navigate('/materials') : undefined}
              >
                Todavía no hay recomendaciones. Ejecuta un análisis para generarlas.
              </StateCard>
            )}
          </div>
        ) : (
          <>
            <RecTable items={page.items} busy={isFetching && isPlaceholderData} />
            <Pagination page={page.page} pageSize={page.pageSize} total={page.total} onPage={(next) => update({ page: next })} />
          </>
        )}
      </div>

      {session?.mode === 'demo' && <DemoControls show={['analysis']} />}
      <DemoDataToggle />
      <p className="sr-only" aria-live="polite">{`${formatInteger(page.total)} recomendaciones`}</p>
    </div>
  )
}
