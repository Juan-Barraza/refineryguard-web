import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useCallback, useRef } from 'react'
import { apiGet, apiPost } from '../../shared/api/client'
import { isApiError } from '../../shared/errors/ApiError'
import { useSession } from '../auth/session'
import type { DemoResult } from '../recommendations/types'
import { simulationsDemo } from './demo'
import type { PolicyReviewPayload, SimulationDetail } from './types'
import { demoLatency } from '../../shared/api/demoLatency'

/** Mismo patrón que materiales: modo demo → datos de ejemplo marcados; modo core → /api/v1. */

/** Intervalo de consulta mientras una simulación corre. Es un objeto para poder acortarlo en pruebas. */
export const simulationPolling = { ms: 3000 }

function retryOnce(failureCount: number, error: unknown): boolean {
  if (isApiError(error) && [401, 403, 404].includes(error.status)) return false
  return failureCount < 1
}

/** GET /simulations/{id}. Si está RUNNING consulta cada 3 s; react-query la detiene al salir de la pantalla. */
export function useSimulation(id: string) {
  const { session } = useSession()
  const mode = session?.mode
  return useQuery<DemoResult<SimulationDetail>>({
    queryKey: ['simulation', mode, id],
    enabled: Boolean(mode),
    retry: retryOnce,
    retryDelay: 800,
    refetchInterval: (query) => (query.state.data?.data.status === 'RUNNING' ? simulationPolling.ms : false),
    queryFn: async ({ signal }) => {
      if (mode === 'demo') { await demoLatency(); return { data: simulationsDemo.get(id), isDemo: true } }
      return { data: await apiGet<SimulationDetail>(`/simulations/${encodeURIComponent(id)}`, signal), isDemo: false }
    },
  })
}

/** Última simulación terminada. null = todavía no hay ninguna. */
export function useLatestSimulationId() {
  const { session } = useSession()
  const mode = session?.mode
  return useQuery<string | null>({
    queryKey: ['simulation-latest', mode],
    enabled: Boolean(mode),
    retry: retryOnce,
    retryDelay: 800,
    queryFn: async ({ signal }) => {
      if (mode === 'demo') { await demoLatency(); return simulationsDemo.latestId() }
      try {
        const latest = await apiGet<{ id: string }>('/simulations/latest', signal)
        return latest.id
      } catch (error) {
        if (isApiError(error) && error.status === 404) return null
        throw error
      }
    },
  })
}

/** «Proponer revisión de política». El envío único lo garantiza el cerrojo + `isPending` + el cierre del diálogo. */
export function useProposePolicyReview(id: string) {
  const { session } = useSession()
  const queryClient = useQueryClient()
  const mode = session?.mode
  const inFlight = useRef(false)

  return useMutation<SimulationDetail, Error, PolicyReviewPayload>({
    mutationFn: async (payload) => {
      if (inFlight.current) throw new Error('Ya hay un envío en curso')
      inFlight.current = true
      try {
        if (mode === 'demo') {
          if (!session) throw new Error('Sin sesión')
          return simulationsDemo.propose(id, payload.reason, session.role)
        }
        return await apiPost<SimulationDetail>(`/simulations/${encodeURIComponent(id)}/policy-review`, payload)
      } finally {
        inFlight.current = false
      }
    },
    onSuccess: (detail) => {
      queryClient.setQueryData<DemoResult<SimulationDetail>>(['simulation', mode, id], { data: detail, isDemo: mode === 'demo' })
    },
  })
}

/** Solo modo demo: deshace la propuesta enviada. */
export function useUndoProposal(id: string) {
  const { session } = useSession()
  const queryClient = useQueryClient()
  const mode = session?.mode
  return useCallback(() => {
    if (mode !== 'demo') return
    const detail = simulationsDemo.undoPropose(id)
    queryClient.setQueryData<DemoResult<SimulationDetail>>(['simulation', mode, id], { data: detail, isDemo: true })
  }, [mode, id, queryClient])
}
