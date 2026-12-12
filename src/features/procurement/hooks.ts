import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useCallback, useEffect, useRef, useState } from 'react'
import { apiGet, apiPost } from '../../shared/api/client'
import { isApiError } from '../../shared/errors/ApiError'
import { useSession } from '../auth/session'
import { newIdempotencyKey } from '../purchase-orders/hooks'
import type { DemoResult } from '../recommendations/types'
import { procurementDemo } from './demo'
import type { Movement, MovementDraft, MovementPage, MovementPreview } from './types'
import { demoLatency } from '../../shared/api/demoLatency'

/** Modo demo → datos de ejemplo marcados; modo core → /api/v1/inventory/movements. */

export const MOVEMENTS_PAGE_SIZE = 10
export const PREVIEW_DEBOUNCE_MS = 400

function retryOnce(failureCount: number, error: unknown): boolean {
  if (isApiError(error) && [401, 403, 404].includes(error.status)) return false
  return failureCount < 1
}

export { newIdempotencyKey }

export function useMovements(page: number) {
  const { session } = useSession()
  const mode = session?.mode
  return useQuery<DemoResult<MovementPage>>({
    queryKey: ['movements', mode, page],
    enabled: Boolean(mode),
    retry: retryOnce,
    retryDelay: 800,
    placeholderData: keepPreviousData,
    queryFn: async ({ signal }) => {
      if (mode === 'demo') { await demoLatency(); return { data: procurementDemo.list(page, MOVEMENTS_PAGE_SIZE), isDemo: true } }
      return { data: await apiGet<MovementPage>(`/inventory/movements?page=${page}&pageSize=${MOVEMENTS_PAGE_SIZE}`, signal), isDemo: false }
    },
  })
}

/** Lo que cambia el saldo. La observación no entra: escribirla no debe repetir la consulta. */
function previewKey(draft: MovementDraft | null): string | null {
  if (!draft) return null
  return [draft.type, draft.materialCode, draft.purchaseOrderId ?? '', draft.direction ?? '', draft.quantity].join('|')
}

/**
 * Saldo resultante antes de registrar. `data: null` = Core aún no ofrece la vista previa (404/405/501):
 * la pantalla dice que el saldo se confirma al registrar. `null` como borrador = formulario incompleto.
 */
export function useMovementPreview(draft: MovementDraft | null, delay = PREVIEW_DEBOUNCE_MS) {
  const { session } = useSession()
  const mode = session?.mode
  const rawKey = previewKey(draft)
  // Espera `delay` ms sin cambios en lo que mueve el saldo antes de consultar (una petición por pausa, no por tecla).
  const [settled, setSettled] = useState<{ key: string | null; draft: MovementDraft | null }>({ key: rawKey, draft })
  useEffect(() => {
    if (rawKey === settled.key) return
    if (rawKey === null) {
      setSettled({ key: null, draft: null })
      return
    }
    const timer = window.setTimeout(() => setSettled({ key: rawKey, draft }), delay)
    return () => window.clearTimeout(timer)
    // `draft` solo cambia el resultado cuando cambia `rawKey`.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [rawKey, delay, settled.key])

  const settledDraft = settled.draft
  const waiting = rawKey !== null && rawKey !== settled.key

  const query = useQuery<DemoResult<MovementPreview | null>>({
    queryKey: ['movement-preview', mode, settled.key],
    enabled: Boolean(mode) && settledDraft !== null,
    retry: (failureCount, error) => !(isApiError(error) && [401, 403, 404, 405, 409, 422, 501].includes(error.status)) && failureCount < 1,
    retryDelay: 800,
    staleTime: 0,
    queryFn: async ({ signal }) => {
      if (!settledDraft) return { data: null, isDemo: mode === 'demo' }
      if (mode === 'demo') return { data: procurementDemo.preview(settledDraft), isDemo: true }
      try {
        return { data: await apiPost<MovementPreview>('/inventory/movements/preview', toPayload(settledDraft), signal), isDemo: false }
      } catch (error) {
        if (isApiError(error) && [404, 405, 501].includes(error.status)) return { data: null, isDemo: false }
        throw error
      }
    },
  })
  return { ...query, waiting, active: rawKey !== null }
}

function toPayload(draft: MovementDraft) {
  return {
    type: draft.type,
    materialCode: draft.materialCode,
    purchaseOrderId: draft.purchaseOrderId,
    workOrder: draft.workOrder,
    direction: draft.direction,
    quantity: draft.quantity,
    note: draft.note,
  }
}

export interface RegisterVariables {
  draft: MovementDraft
  /** Se genera al montar el formulario y se renueva tras cada registro: un reintento reutiliza la misma clave. */
  idempotencyKey: string
  /** En demo solo se guarda nombre y tamaño; en modo core la carga queda pendiente del contrato. */
  evidence: { name: string; size: number } | null
}

function invalidateAfterMovement(queryClient: ReturnType<typeof useQueryClient>) {
  for (const key of ['movements', 'movement-preview', 'materials', 'material', 'purchase-orders', 'purchase-order', 'suppliers']) {
    void queryClient.invalidateQueries({ queryKey: [key] })
  }
}

/** Registrar un movimiento. El envío único lo garantiza el cerrojo + `isPending`; la clave evita duplicados al reintentar. */
export function useRegisterMovement() {
  const { session } = useSession()
  const queryClient = useQueryClient()
  const mode = session?.mode
  const inFlight = useRef(false)

  return useMutation<Movement, Error, RegisterVariables>({
    mutationFn: async ({ draft, idempotencyKey, evidence }) => {
      if (inFlight.current) throw new Error('Ya hay un envío en curso')
      inFlight.current = true
      try {
        if (mode === 'demo') {
          if (!session) throw new Error('Sin sesión')
          return procurementDemo.register(draft, session.role, session.name, evidence)
        }
        return await apiPost<Movement>('/inventory/movements', toPayload(draft), undefined, { 'Idempotency-Key': idempotencyKey })
      } finally {
        inFlight.current = false
      }
    },
    onSuccess: () => invalidateAfterMovement(queryClient),
  })
}

/** Solo modo demo: deshace un movimiento registrado desde la pantalla. */
export function useUndoMovement() {
  const { session } = useSession()
  const queryClient = useQueryClient()
  const mode = session?.mode
  return useCallback(
    (id: string) => {
      if (mode !== 'demo') return
      procurementDemo.undo(id)
      invalidateAfterMovement(queryClient)
    },
    [mode, queryClient],
  )
}
