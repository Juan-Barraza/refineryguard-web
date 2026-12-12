import { PlanActions } from '../operations/CoreActions'
import { useEffect, useMemo, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { Skeleton } from '../../shared/components/Skeleton'
import { StateCard, stateKindForStatus } from '../../shared/components/StateCard'
import { useToast } from '../../shared/components/Toast'
import { isApiError } from '../../shared/errors/ApiError'
import { bogotaCivilDate, formatCivilDate } from '../../shared/formatters'
import { useSession } from '../auth/session'
import { useDashboard } from '../dashboard/useDashboard'
import { DemoDataToggle } from '../recommendations/DemoDataToggle'
import { endOfMonth, endOfWeek, isCivilDate, shiftMonth, shiftWeek, startOfMonth, startOfWeek } from './calendar'
import { CancelImpactPanel } from './CancelImpactPanel'
import { CalendarEmpty } from './CalendarEmpty'
import { CancelPlanDialog } from './CancelPlanDialog'
import { usePlan, usePlans, useUndoCancelPlan } from './hooks'
import { PlanCalendar } from './PlanCalendar'
import { PlanDetailCard } from './PlanDetailCard'
import { PlanKpiCards } from './PlanKpiCards'
import { PlanList } from './PlanList'
import { canCancelPlan } from './permissions'
import type { CalendarView, PlanDetail } from './types'
import './maintenance.css'
import { LoadingRegion } from '../../shared/components/LoadingRegion'

function ageLabel(since: number): string {
  const minutes = Math.max(1, Math.round((Date.now() - since) / 60000))
  return minutes < 60 ? `${minutes} min` : `${Math.round(minutes / 60)} h`
}

function parseView(value: string | null): CalendarView {
  return value === 'week' || value === 'list' ? value : 'month'
}

function rangeFor(view: CalendarView, anchor: string): { from: string; to: string } {
  return view === 'week' ? { from: startOfWeek(anchor), to: endOfWeek(anchor) } : { from: startOfMonth(anchor), to: endOfMonth(anchor) }
}

function Hero() {
  return (
    <header className="page-hero">
      <p className="page-hero__eyebrow">07 — Planes de mantenimiento D/E</p>
      <h1>Lo que cada parada necesita, a tiempo</h1>
      <p className="page-hero__lead">Fecha requerida y fecha límite de compra de cada plan.</p>
    </header>
  )
}

function PageSkeleton() {
  return (
    <LoadingRegion label="los planes" minHeight={640}>
      <div aria-hidden="true">
        <PlanKpiCards kpis={null} />
        <div className="card cal-card"><Skeleton height={28} width={220} /><div style={{ height: 16 }} /><Skeleton height={420} radius={12} /></div>
      </div>
    </LoadingRegion>
  )
}

function MaintenanceView({ today }: { today: string }) {
  const [params, setParams] = useSearchParams()
  const { session, signOut } = useSession()
  const { show } = useToast()

  const view = parseView(params.get('view'))
  const dateParam = params.get('date')
  const anchor = isCivilDate(dateParam) ? dateParam : today
  const dayParam = params.get('day')
  const day = isCivilDate(dayParam) ? dayParam : null
  const planParam = params.get('plan')

  const { from, to } = rangeFor(view, anchor)
  const plansQuery = usePlans(from, to)
  const calendar = plansQuery.data?.data
  const plans = calendar?.plans ?? []

  // Elegido por defecto: el primer plan en riesgo del rango (o el primero) tal como lo ordena Core. Nada se calcula aquí.
  const defaultId = plans.find((plan) => plan.status === 'AT_RISK')?.id ?? plans[0]?.id ?? null
  const selectedId = planParam ?? defaultId
  const detailQuery = usePlan(selectedId)
  const detail = detailQuery.data?.data

  const [impactFor, setImpactFor] = useState<string | null>(null)
  const [dialogOpen, setDialogOpen] = useState(false)
  const undoCancel = useUndoCancelPlan(selectedId ?? '')

  const canCancel = Boolean(session && (session.mode==='demo'?canCancelPlan(session.role):session.permissions?.includes('plans:write') && detailQuery.data?.data.rawStatus==='ACTIVE'))
  const showImpact = canCancel && impactFor !== null && impactFor === selectedId && detail?.status !== 'CANCELLED'

  function patch(changes: Record<string, string | null>, replace = false) {
    const copy = new URLSearchParams(params)
    for (const [key, value] of Object.entries(changes)) {
      if (value == null) copy.delete(key)
      else copy.set(key, value)
    }
    setParams(copy, { replace })
  }

  // Si llega ?plan= sin fecha (enlace desde Materiales), el calendario salta al mes de su fecha requerida.
  useEffect(() => {
    if (planParam && !dateParam && detail && detail.id === planParam) patch({ date: detail.requiredDate }, true)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [planParam, dateParam, detail?.id])

  const unauthorized = isApiError(plansQuery.error) && plansQuery.error.status === 401
  useEffect(() => {
    if (unauthorized) signOut()
  }, [unauthorized, signOut])

  function onSelect(planId: string) {
    patch({ plan: planId })
    setImpactFor(null)
    document.getElementById('plan-detail')?.scrollIntoView?.({ block: 'nearest' })
  }

  function onShift(delta: -1 | 1) {
    patch({ date: view === 'week' ? shiftWeek(anchor, delta) : shiftMonth(anchor, delta), day: null })
  }

  function onToday() {
    patch({ date: null, day: null }, true)
  }

  function onView(next: CalendarView) {
    patch({ view: next === 'month' ? null : next, day: null }, true)
  }

  function onMore(target: string) {
    patch({ view: 'list', date: target, day: target })
  }

  function cancelled(plan: PlanDetail) {
    setDialogOpen(false)
    setImpactFor(null)
    const message = `Plan ${plan.id} cancelado.`
    show(session?.mode === 'demo' ? { message, actionLabel: 'Deshacer', onAction: undoCancel, duration: 5000 } : { message, duration: 5000 })
  }

  const listPlans = day ? plans.filter((plan) => plan.requiredDate === day || plan.purchaseDeadline === day) : plans
  const failed = plansQuery.isError && !calendar
  const stale = Boolean(calendar) && (plansQuery.isError || calendar?.freshness === 'stale')

  return (
    <>
      {stale && (
        <p className="stale-badge mt__stale" role="status">
          Datos de hace {ageLabel(plansQuery.dataUpdatedAt)} · <button type="button" onClick={() => void plansQuery.refetch()}>Reintentar</button>
        </p>
      )}

      {plansQuery.isPending ? (
        <PageSkeleton />
      ) : failed ? (
        <div className="page-shell__state">
          {unauthorized ? (
            <StateCard kind="401" actionLabel="Entrar de nuevo" onAction={signOut} />
          ) : (
            <StateCard kind={stateKindForStatus(isApiError(plansQuery.error) ? plansQuery.error.status : null)} title="No pudimos cargar los planes" actionLabel="Reintentar" onAction={() => void plansQuery.refetch()} />
          )}
        </div>
      ) : (
        <>
          <PlanKpiCards kpis={calendar?.kpis ?? null} />
          <PlanCalendar view={view} anchor={anchor} today={today} plans={plans} selectedId={selectedId} loading={plansQuery.isFetching && plansQuery.isPlaceholderData}
            onSelect={onSelect} onMore={onMore} onShift={onShift} onView={onView} onToday={onToday}>
            {day && (
              <p className="po-filter mt-dayfilter">
                <span className="eyebrow">Filtro</span>
                <span className="po-filter__chip">
                  Día: <strong>{formatCivilDate(day)}</strong>
                  <button type="button" onClick={() => patch({ day: null }, true)} aria-label={`Quitar el filtro del día ${formatCivilDate(day)}`}>✕</button>
                </span>
              </p>
            )}
            {listPlans.length === 0 ? (
              day ? (
                <CalendarEmpty message="Sin planes ese día" actionLabel="Ver el mes" onAction={() => patch({ day: null, view: null }, true)} />
              ) : (
                <CalendarEmpty
                  message="Sin planes este mes"
                  actionLabel={anchor.slice(0, 7) !== today.slice(0, 7) ? 'Ir a hoy' : undefined}
                  onAction={onToday}
                />
              )
            ) : (
              <PlanList plans={listPlans} selectedId={selectedId} onSelect={onSelect} />
            )}
          </PlanCalendar>

          <div className={`mt-bottom${showImpact ? ' is-split' : ''}`}>
            <PlanDetailCard
              planId={selectedId} plan={detail} pending={Boolean(selectedId) && detailQuery.isPending} error={detailQuery.error}
              onRetry={() => void detailQuery.refetch()} canCancel={canCancel} cancelling={showImpact}
              onCancel={() => setImpactFor(selectedId)}
            />
            {showImpact && selectedId && (
              <CancelImpactPanel planId={selectedId} onKeep={() => setImpactFor(null)} onConfirm={() => setDialogOpen(true)} />
            )}
          </div>
        </>
      )}

      <PlanActions plan={detail} />
      {dialogOpen && detail && (
        <CancelPlanDialog plan={detail} onClose={() => setDialogOpen(false)} onDone={cancelled} onSignOut={signOut} />
      )}
    </>
  )
}

/** `/maintenance`: Lo que cada parada necesita, a tiempo (Figma 10). */
export function MaintenancePage() {
  const dashboard = useDashboard()
  const asOf = dashboard.data?.data.asOf
  const today = useMemo(() => {
    if (asOf) return bogotaCivilDate(asOf)
    return dashboard.isError ? bogotaCivilDate(new Date().toISOString()) : null
  }, [asOf, dashboard.isError])

  return (
    <div className="page-shell mt">
      <Hero />
      {today ? <MaintenanceView today={today} /> : <PageSkeleton />}
      <DemoDataToggle />
    </div>
  )
}
