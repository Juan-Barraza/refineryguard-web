import { useMutation, useQuery } from '@tanstack/react-query'
import { useCallback, useRef } from 'react'
import { apiGet, apiPost } from '../../shared/api/client'
import { isApiError } from '../../shared/errors/ApiError'
import { useSession } from '../auth/session'
import { assistantDemo } from './demo'
import type { AssistantAnswer, AssistantQuestion, AssistantStatus } from './types'

/** Mismo patrón que el resto: modo demo → respuestas de ejemplo marcadas; modo core → /api/v1/assistant. */

/** Estado del motor. Un 404 significa que Core aún no lo expone: el chip se oculta hasta la primera respuesta. */
export function useAssistantStatus(enabled: boolean) {
  const { session } = useSession()
  const mode = session?.mode
  return useQuery<AssistantStatus>({
    queryKey: ['assistant-status', mode],
    enabled: Boolean(mode) && enabled,
    retry: false,
    staleTime: 30_000,
    queryFn: async ({ signal }) => {
      if (mode === 'demo') return assistantDemo.status()
      return apiGet<AssistantStatus>('/assistant/status', signal)
    },
  })
}

export function statusUnavailable(error: unknown): boolean {
  return isApiError(error) && error.status === 404
}

/**
 * Envía una pregunta. Un solo envío a la vez (cerrojo + `isPending`) y cancelable: al cerrar el panel
 * se aborta la petición en curso. Si Core cambia a respuesta en flujo (SSE), solo cambia este archivo.
 */
export function useAskAssistant() {
  const { session } = useSession()
  const mode = session?.mode
  const inFlight = useRef(false)
  const controller = useRef<AbortController | null>(null)

  const mutation = useMutation<AssistantAnswer, Error, AssistantQuestion>({
    mutationFn: async (payload) => {
      if (inFlight.current) throw new Error('Ya hay una pregunta en curso')
      inFlight.current = true
      const abort = new AbortController()
      controller.current = abort
      try {
        if (mode === 'demo') return await assistantDemo.chat(payload, abort.signal)
        return await apiPost<AssistantAnswer>('/assistant/chat', payload, abort.signal)
      } finally {
        inFlight.current = false
        controller.current = null
      }
    },
  })

  const cancel = useCallback(() => controller.current?.abort(), [])
  const { mutateAsync, isPending } = mutation
  return { ask: mutateAsync, cancel, isPending }
}

export function isAbort(error: unknown): boolean {
  return error instanceof DOMException && error.name === 'AbortError'
}
