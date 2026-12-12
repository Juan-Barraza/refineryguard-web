import { apiPatch } from '../../shared/api/client'
import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useCallback, useRef } from 'react'
import { calendar, plan, impact } from '../../shared/api/operations'
import { isApiError, ApiError } from '../../shared/errors/ApiError'
import { useSession } from '../auth/session'
import type { DemoResult } from '../recommendations/types'
import { maintenanceDemo } from './demo'
import type { CancellationImpact, CancelPlanPayload, PlanCalendar, PlanDetail } from './types'
import { demoLatency } from '../../shared/api/demoLatency'

/** Modo demo → datos de ejemplo marcados; modo core → /api/v1. */

function retryOnce(failureCount: number, error: unknown): boolean {
  if (isApiError(error) && [401, 403, 404].includes(error.status)) return false
  return failureCount < 1
}

/** Planes con alguna fecha entre `from` y `to` (fechas civiles) y el resumen de la cartera. */
export function usePlans(from: string, to: string) {
  const { session } = useSession()
  const mode = session?.mode
  return useQuery<DemoResult<PlanCalendar>>({
    queryKey: ['plans', mode, from, to],
    enabled: Boolean(mode),
    retry: retryOnce,
    retryDelay: 800,
    placeholderData: keepPreviousData,
    queryFn: async ({ signal }) => {
      if (mode === 'demo') {
        await demoLatency()
        return { data: maintenanceDemo.calendar(from, to), isDemo: true }
      }
      return { data: await calendar(from, to, signal), isDemo: false }
    },
  })
}

export function usePlan(id: string | null) {
  const { session } = useSession()
  const mode = session?.mode
  return useQuery<DemoResult<PlanDetail>>({
    queryKey: ['plan', mode, id],
    enabled: Boolean(mode) && Boolean(id),
    retry: retryOnce,
    retryDelay: 800,
    queryFn: async ({ signal }) => {
      if (mode === 'demo') {
        await demoLatency()
        return { data: maintenanceDemo.get(id!), isDemo: true }
      }
      return { data: await plan(id!, signal), isDemo: false }
    },
  })
}

/** Lo que pasa si se cancela el plan. Solo se pide cuando la persona abre la tarjeta de impacto. */
export function useCancellationImpact(id: string | null, enabled: boolean) {
  const { session } = useSession()
  const mode = session?.mode
  return useQuery<DemoResult<CancellationImpact>>({
    queryKey: ['plan-impact', mode, id],
    enabled: Boolean(mode) && Boolean(id) && enabled,
    retry: retryOnce,
    retryDelay: 800,
    queryFn: async ({ signal }) => {
      if (mode === 'demo') {
        await demoLatency()
        return { data: maintenanceDemo.impact(id!), isDemo: true }
      }
      return { data: await impact(id!, signal), isDemo: false }
    },
  })
}

interface CancelVariables extends CancelPlanPayload {
  /** Se genera al abrir el diálogo: un reintento reutiliza la misma clave. */
  idempotencyKey: string
}

function invalidatePlans(queryClient: ReturnType<typeof useQueryClient>) {
  void queryClient.invalidateQueries({
    predicate: (q) => ['plans', 'reservations', 'dashboard', 'materials', 'material'].includes(String(q.queryKey[0])),
  })
  void queryClient.invalidateQueries({ queryKey: ['plan'] })
  void queryClient.invalidateQueries({ queryKey: ['plan-impact'] })
}

/** Cancelar un plan. El envío único lo garantiza el cerrojo + `isPending`; la clave evita duplicados al reintentar. */
export function useCancelPlan(id: string) {
  const { session } = useSession()
  const queryClient = useQueryClient()
  const mode = session?.mode
  const inFlight = useRef(false)

  return useMutation<PlanDetail, Error, CancelVariables>({
    mutationFn: async ({ reason, idempotencyKey }) => {
      if (inFlight.current) throw new Error('Ya hay un envío en curso')
      inFlight.current = true
      try {
        if (mode === 'demo') {
          if (!session) throw new Error('Sin sesión')
          return maintenanceDemo.cancel(id, reason, session.role)
        }
        const current = queryClient.getQueryData<DemoResult<PlanDetail>>(['plan', mode, id])?.data
        if (!current?.version) throw new ApiError(409)
        await apiPatch('/plans/' + encodeURIComponent(id), {
          status: 'CANCELLED',
          expected_version: current.version,
          reason,
        })
        return plan(id)
      } finally {
        inFlight.current = false
      }
    },
    onSuccess: () => invalidatePlans(queryClient),
  })
}

/** Solo modo demo: restaura el plan cancelado. */
export function useUndoCancelPlan(id: string) {
  const { session } = useSession()
  const queryClient = useQueryClient()
  const mode = session?.mode
  return useCallback(() => {
    if (mode !== 'demo') return
    maintenanceDemo.undo(id)
    invalidatePlans(queryClient)
  }, [mode, id, queryClient])
}
