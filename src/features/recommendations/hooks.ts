import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useCallback, useEffect, useRef, useState } from 'react'
import { apiGet, apiPost } from '../../shared/api/client'
import { useToast } from '../../shared/components/Toast'
import { useSession } from '../auth/session'
import { isApiError } from '../../shared/errors/ApiError'
import { demoStore } from './demo'
import { recommendation, recPage, catalog } from '../../shared/api/catalog'
import { keyHeader } from '../../shared/api/client'
import type {
  ActionPayload,
  AnalysisJob,
  DemoResult,
  RecommendationActionType,
  RecommendationDetail,
  RecommendationPage,
  RecommendationQuery,
} from './types'
import { demoLatency } from '../../shared/api/demoLatency'

/** Patrón de useDashboard: modo demo → datos de ejemplo marcados; modo core → /api/v1. */

/** Un reintento ante fallos transitorios y después error; 401/403/404 no se reintentan. */
function retryOnce(failureCount: number, error: unknown): boolean {
  if (isApiError(error) && [401, 403, 404].includes(error.status)) return false
  return failureCount < 1
}

export function useRecommendations(query: RecommendationQuery) {
  const { session } = useSession()
  const mode = session?.mode
  return useQuery<DemoResult<RecommendationPage>>({
    queryKey: ['recommendations', mode, query],
    enabled: Boolean(mode),
    retry: retryOnce,
    retryDelay: 800,
    placeholderData: keepPreviousData,
    queryFn: async ({ signal }) => {
      if (mode === 'demo') {
        await demoLatency()
        return { data: demoStore.list(query), isDemo: true }
      }
      return { data: await recPage(query, signal), isDemo: false }
    },
  })
}

export function useRecommendation(id: string) {
  const { session } = useSession()
  const mode = session?.mode
  return useQuery<DemoResult<RecommendationDetail>>({
    queryKey: ['recommendation', mode, id],
    enabled: Boolean(mode),
    retry: retryOnce,
    retryDelay: 800,
    queryFn: async ({ signal }) => {
      if (mode === 'demo') {
        await demoLatency()
        return { data: demoStore.get(id), isDemo: true }
      }
      return { data: await recommendation(id, signal), isDemo: false }
    },
  })
}

interface ActionVariables {
  kind: RecommendationActionType
  payload: ActionPayload
}

/** validate / approve / reject. El envío único lo garantiza `isPending` + el cierre del diálogo. */
export function useRecommendationAction(id: string) {
  const { session } = useSession()
  const queryClient = useQueryClient()
  const mode = session?.mode
  const inFlight = useRef(false)

  return useMutation<RecommendationDetail, Error, ActionVariables>({
    mutationFn: async ({ kind, payload }) => {
      if (inFlight.current) throw new Error('Ya hay un envío en curso')
      inFlight.current = true
      try {
        if (mode === 'demo') {
          if (!session) throw new Error('Sin sesión')
          return demoStore.act(id, kind, payload, { name: session.name, role: session.role })
        }
        await apiPost(`/recommendations/${encodeURIComponent(id)}/${kind}`, {
          reason: payload.reason,
          expected_version: payload.version,
        })
        return recommendation(id)
      } finally {
        inFlight.current = false
      }
    },
    onSuccess: (detail) => {
      queryClient.setQueryData<DemoResult<RecommendationDetail>>(['recommendation', mode, id], {
        data: detail,
        isDemo: mode === 'demo',
      })
      void queryClient.invalidateQueries({
        predicate: (q) =>
          ['recommendations', 'materials', 'material', 'dashboard', 'simulation-latest'].includes(
            String(q.queryKey[0]),
          ),
      })
    },
  })
}

/** Solo modo demo: deshace la última acción. */
export function useUndoRecommendation(id: string) {
  const { session } = useSession()
  const queryClient = useQueryClient()
  const mode = session?.mode
  return useCallback(() => {
    if (mode !== 'demo') return
    const detail = demoStore.undo(id)
    queryClient.setQueryData<DemoResult<RecommendationDetail>>(['recommendation', mode, id], {
      data: detail,
      isDemo: true,
    })
    void queryClient.invalidateQueries({
      predicate: (q) =>
        ['recommendations', 'materials', 'material', 'dashboard', 'simulation-latest'].includes(String(q.queryKey[0])),
    })
  }, [mode, id, queryClient])
}

export type AnalysisPhase = 'idle' | 'running' | 'failed'

const POLL_MS = 3000

/**
 * POST /analyses → 202 + job_id; luego consulta GET /jobs/{id} cada 3 s hasta SUCCEEDED/FAILED.
 * La consulta se cancela al salir de la pantalla (react-query la detiene al desmontar).
 */
export function useAnalysisJob() {
  const { session } = useSession()
  const queryClient = useQueryClient()
  const { show } = useToast()
  const mode = session?.mode
  const [jobId, setJobId] = useState<string | null>(null)
  const [startFailed, setStartFailed] = useState(false)
  const handled = useRef<string | null>(null)

  const pendingKey = useRef<Record<string, string>>()
  const start = useMutation<{ jobId: string }, Error>({
    mutationFn: async () => {
      if (mode === 'demo') return demoStore.startAnalysis()
      const material_codes = (await catalog()).map((m) => m.code)
      pendingKey.current ??= keyHeader()
      const response = await apiPost<{ job_id: string }>(
        '/analyses',
        { material_codes, horizon_months: 12, iterations: 50, seed: 42, mode: 'OPERATING' },
        undefined,
        pendingKey.current,
      )
      return { jobId: response.job_id }
    },
    onMutate: () => setStartFailed(false),
    onSuccess: ({ jobId: id }) => {
      pendingKey.current = undefined
      handled.current = null
      setJobId(id)
    },
    onError: (error) => {
      if (isApiError(error) && error.status >= 400 && error.status < 500) pendingKey.current = undefined
      setStartFailed(true)
    },
  })

  const job = useQuery<AnalysisJob>({
    queryKey: ['job', mode, jobId],
    enabled: Boolean(jobId && mode),
    refetchInterval: (query) => (query.state.data?.status === 'RUNNING' ? POLL_MS : false),
    queryFn: async ({ signal }) => {
      if (mode === 'demo') return demoStore.getJob(jobId!)
      const j = await apiGet<{
        job_id: string
        status: 'QUEUED' | AnalysisJob['status']
        parameters: { count: number; horizon_months: number }
      }>('/jobs/' + encodeURIComponent(jobId!), signal)
      return {
        id: j.job_id,
        status: j.status === 'QUEUED' ? 'RUNNING' : j.status,
        materials: j.parameters.count,
        months: j.parameters.horizon_months,
        progress: null,
      }
    },
  })

  const status = job.data?.status
  useEffect(() => {
    if (!jobId || status !== 'SUCCEEDED' || handled.current === jobId) return
    handled.current = jobId
    void queryClient.invalidateQueries({
      predicate: (q) =>
        ['recommendations', 'materials', 'material', 'dashboard', 'simulation-latest'].includes(String(q.queryKey[0])),
    })
    show({ message: 'Análisis terminado. Recomendaciones actualizadas.' })
    setJobId(null)
  }, [jobId, status, queryClient, show])

  let phase: AnalysisPhase = 'idle'
  if (startFailed || status === 'FAILED' || (job.isError && !job.data)) phase = 'failed'
  else if (start.isPending || (jobId && status !== 'SUCCEEDED')) phase = 'running'

  const run = useCallback(() => {
    if (start.isPending || phase === 'running') return
    if (jobId && job.isError) {
      void job.refetch()
      return
    }
    setJobId(null)
    start.mutate()
  }, [start, phase, jobId, job])

  return {
    phase,
    run,
    job: job.data ?? null,
    jobId,
    /** Falló al crear el trabajo (503…) o al consultarlo, no el trabajo en sí. */
    requestFailed: startFailed || (job.isError && !job.data),
  }
}
