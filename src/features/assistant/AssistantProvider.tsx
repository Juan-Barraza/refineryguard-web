import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import { isApiError } from '../../shared/errors/ApiError'
import { isAbort, statusUnavailable, useAskAssistant, useAssistantStatus } from './hooks'
import { contextFromLocation, isAssistantOpen, searchWithoutAssistant, type AssistantContext } from './links'
import type { AssistantAnswer, AssistantEngine, AssistantTarget } from './types'

/** Máximo de turnos en memoria; al pasar de ahí se quitan los más viejos. */
export const MAX_TURNS = 20

/** Marca la entrada del historial que abrió el panel: al cerrar se vuelve atrás en vez de apilar otra. */
export const OPENED_STATE = { assistantOpened: true } as const

export type TurnError = { status: number | 'cancelled' }

export interface Turn {
  id: number
  question: string
  context?: AssistantTarget
  state: 'pending' | 'done' | 'error'
  answer?: AssistantAnswer
  error?: TurnError
}

/** Texto devuelto al campo tras un 422 (pregunta vacía o demasiado larga). */
export interface Draft {
  text: string
  message: string
}

/** Estado del motor para el chip: null = no se sabe (Core no expone el estado y aún no hay respuesta). */
export type EngineState = 'LLM' | 'RULES' | 'DOWN' | null

interface AssistantContextValue {
  open: boolean
  turns: Turn[]
  context: AssistantContext | null
  engine: EngineState
  busy: boolean
  announcement: string
  draft: Draft | null
  close: () => void
  ask: (question: string) => void
  retry: (turnId: number) => void
  reset: () => void
  clearDraft: () => void
}

const Ctx = createContext<AssistantContextValue | null>(null)

export function AssistantProvider({ children }: { children: ReactNode }) {
  const location = useLocation()
  const navigate = useNavigate()
  const { ask: send, cancel } = useAskAssistant()

  const open = isAssistantOpen(location.search)
  const context = useMemo(() => contextFromLocation(location.pathname, location.search), [location.pathname, location.search])

  const [turns, setTurns] = useState<Turn[]>([])
  const [announcement, setAnnouncement] = useState('')
  const [draft, setDraft] = useState<Draft | null>(null)
  const counter = useRef(0)
  const busyRef = useRef(false)
  const [busy, setBusy] = useState(false)

  const status = useAssistantStatus(open)

  const patch = useCallback((id: number, change: Partial<Turn>) => {
    setTurns((current) => current.map((turn) => (turn.id === id ? { ...turn, ...change } : turn)))
  }, [])

  const run = useCallback(
    async (id: number, question: string, target?: AssistantTarget) => {
      busyRef.current = true
      setBusy(true)
      patch(id, { state: 'pending', error: undefined })
      try {
        const answer = await send({ question, context: target })
        patch(id, { state: 'done', answer })
        setAnnouncement('Respuesta lista')
        window.setTimeout(() => setAnnouncement(''), 1500)
      } catch (error) {
        if (isAbort(error)) {
          patch(id, { state: 'error', error: { status: 'cancelled' } })
        } else if (isApiError(error) && error.status === 422) {
          // La pregunta no se acepta: se quita del hilo y vuelve al campo con el mensaje.
          setTurns((current) => current.filter((turn) => turn.id !== id))
          setDraft({ text: question, message: error.details?.fields?.question ?? error.message })
        } else {
          patch(id, { state: 'error', error: { status: isApiError(error) ? error.status : 0 } })
        }
      } finally {
        busyRef.current = false
        setBusy(false)
      }
    },
    [patch, send],
  )

  const ask = useCallback(
    (question: string) => {
      const text = question.trim()
      if (!text || busyRef.current) return
      counter.current += 1
      const id = counter.current
      const target = context?.target
      setDraft(null)
      setTurns((current) => [...current, { id, question: text, context: target, state: 'pending' as const }].slice(-MAX_TURNS))
      void run(id, text, target)
    },
    [context, run],
  )

  const retry = useCallback(
    (turnId: number) => {
      if (busyRef.current) return
      const turn = turns.find((candidate) => candidate.id === turnId)
      if (turn) void run(turn.id, turn.question, turn.context)
    },
    [run, turns],
  )

  const reset = useCallback(() => {
    cancel()
    setTurns([])
    setDraft(null)
  }, [cancel])

  const close = useCallback(() => {
    cancel()
    if ((location.state as { assistantOpened?: boolean } | null)?.assistantOpened) {
      navigate(-1)
      return
    }
    navigate({ pathname: location.pathname, search: searchWithoutAssistant(location.search), hash: location.hash }, { replace: true })
  }, [cancel, location.hash, location.pathname, location.search, location.state, navigate])

  // Cerrar el panel por cualquier camino (Esc, ✕, Atrás, navegar) cancela la petición en curso.
  useEffect(() => {
    if (!open) cancel()
  }, [open, cancel])

  // Al salir de la sesión se vacía el aviso; el hilo vive y muere con el layout.
  useEffect(() => () => cancel(), [cancel])

  const lastAnswer = [...turns].reverse().find((turn) => turn.state === 'done')?.answer
  const lastTurn = turns[turns.length - 1]
  let engine: EngineState = null
  if (lastTurn?.state === 'error' && lastTurn.error?.status === 503) engine = 'DOWN'
  else if (lastAnswer) engine = lastAnswer.engine satisfies AssistantEngine
  else if (status.data) engine = status.data.llm === 'ONLINE' ? 'LLM' : 'RULES'
  else if (status.isError && !statusUnavailable(status.error)) engine = 'DOWN'

  const value = useMemo<AssistantContextValue>(
    () => ({
      open,
      turns,
      context,
      engine,
      busy,
      announcement,
      draft,
      close,
      ask,
      retry,
      reset,
      clearDraft: () => setDraft(null),
    }),
    [open, turns, context, engine, busy, announcement, draft, close, ask, retry, reset],
  )

  return <Ctx.Provider value={value}>{children}</Ctx.Provider>
}

export function useAssistant(): AssistantContextValue {
  const value = useContext(Ctx)
  if (!value) throw new Error('useAssistant debe usarse dentro de AssistantProvider')
  return value
}
