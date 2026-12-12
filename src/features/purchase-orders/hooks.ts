import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useCallback, useRef } from 'react'
import { apiGet, apiPost } from '../../shared/api/client'
import { isApiError } from '../../shared/errors/ApiError'
import { useSession } from '../auth/session'
import type { DemoResult } from '../recommendations/types'
import { purchaseOrdersDemo } from './demo'
import type { OrderEventPayload, PurchaseOrderBoard, PurchaseOrderDetail } from './types'
import { demoLatency } from '../../shared/api/demoLatency'

/** Mismo patrón que materiales: modo demo → datos de ejemplo marcados; modo core → /api/v1. */

function retryOnce(failureCount: number, error: unknown): boolean {
  if (isApiError(error) && [401, 403, 404].includes(error.status)) return false
  return failureCount < 1
}

export function usePurchaseOrder(id: string) {
  const { session } = useSession()
  const mode = session?.mode
  return useQuery<DemoResult<PurchaseOrderDetail>>({
    queryKey: ['purchase-order', mode, id],
    enabled: Boolean(mode),
    retry: retryOnce,
    retryDelay: 800,
    queryFn: async ({ signal }) => {
      if (mode === 'demo') { await demoLatency(); return { data: purchaseOrdersDemo.get(id), isDemo: true } }
      return { data: await apiGet<PurchaseOrderDetail>(`/purchase-orders/${encodeURIComponent(id)}`, signal), isDemo: false }
    },
  })
}

/** Tablero: todas las órdenes abiertas agrupadas por hito. */
export function usePurchaseOrders() {
  const { session } = useSession()
  const mode = session?.mode
  return useQuery<DemoResult<PurchaseOrderBoard>>({
    queryKey: ['purchase-orders', mode],
    enabled: Boolean(mode),
    retry: retryOnce,
    retryDelay: 800,
    queryFn: async ({ signal }) => {
      if (mode === 'demo') { await demoLatency(); return { data: purchaseOrdersDemo.board(), isDemo: true } }
      return { data: await apiGet<PurchaseOrderBoard>('/purchase-orders', signal), isDemo: false }
    },
  })
}

interface EventVariables extends OrderEventPayload {
  /** Se genera al abrir el diálogo: un reintento reutiliza la misma clave. */
  idempotencyKey: string
}

/** Evidencia, alternativa homologada o entrega anticipada. El envío único lo garantiza el cerrojo + `isPending`. */
export function useOrderEvent(id: string) {
  const { session } = useSession()
  const queryClient = useQueryClient()
  const mode = session?.mode
  const inFlight = useRef(false)

  return useMutation<PurchaseOrderDetail, Error, EventVariables>({
    mutationFn: async ({ kind, reason, idempotencyKey }) => {
      if (inFlight.current) throw new Error('Ya hay un envío en curso')
      inFlight.current = true
      try {
        if (mode === 'demo') {
          if (!session) throw new Error('Sin sesión')
          return purchaseOrdersDemo.act(id, kind, reason, session.role)
        }
        return await apiPost<PurchaseOrderDetail>(
          `/purchase-orders/${encodeURIComponent(id)}/events`,
          { kind, reason },
          undefined,
          { 'Idempotency-Key': idempotencyKey },
        )
      } finally {
        inFlight.current = false
      }
    },
    onSuccess: (detail) => {
      queryClient.setQueryData<DemoResult<PurchaseOrderDetail>>(['purchase-order', mode, id], { data: detail, isDemo: mode === 'demo' })
    },
  })
}

/** Solo modo demo: deshace el último evento registrado. */
export function useUndoOrderEvent(id: string) {
  const { session } = useSession()
  const queryClient = useQueryClient()
  const mode = session?.mode
  return useCallback(() => {
    if (mode !== 'demo') return
    const detail = purchaseOrdersDemo.undo(id)
    queryClient.setQueryData<DemoResult<PurchaseOrderDetail>>(['purchase-order', mode, id], { data: detail, isDemo: true })
  }, [mode, id, queryClient])
}

/** Clave de idempotencia: una por diálogo abierto. */
export function newIdempotencyKey(): string {
  return typeof crypto !== 'undefined' && 'randomUUID' in crypto
    ? crypto.randomUUID()
    : `${Date.now()}-${Math.random().toString(16).slice(2)}`
}
