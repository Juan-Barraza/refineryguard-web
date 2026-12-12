import { useEffect, useId, useRef, useState } from 'react'
import { useAssistant, type EngineState, type Turn } from './AssistantProvider'
import { type AssistantOrbProps, type AssistantOrbState } from './orb/types'
import { useOrbWebGpu } from './orb/useOrbWebGpu'
import './orb.css'

export type { AssistantOrbProps, AssistantOrbState }

const IRIS_FIBERS = Array.from({ length: 16 }, (_, index) => index)
const SPEAKING_DURATION_MS = 2600

export interface DeriveOrbStateInput {
  busy: boolean
  engine: EngineState
  lastTurnState?: Turn['state']
  speaking?: boolean
  interacting?: boolean
  offline?: boolean
}

/** Calcula el estado visual del orbe a partir del ciclo real del asistente. */
export function deriveOrbState({
  busy,
  engine,
  lastTurnState,
  speaking = false,
  interacting = false,
  offline = false,
}: DeriveOrbStateInput): AssistantOrbState {
  if (busy) return 'thinking'
  if (engine === 'DOWN' || lastTurnState === 'error') return 'error'
  if (offline) return 'offline'
  if (speaking) return 'speaking'
  if (interacting) return 'listening'
  if (engine === 'RULES') return 'offline'
  return 'idle'
}

function useBrowserOffline(): boolean {
  const [offline, setOffline] = useState(() => (typeof navigator !== 'undefined' ? navigator.onLine === false : false))

  useEffect(() => {
    if (typeof window === 'undefined') return
    const sync = () => setOffline(navigator.onLine === false)
    window.addEventListener('online', sync)
    window.addEventListener('offline', sync)
    return () => {
      window.removeEventListener('online', sync)
      window.removeEventListener('offline', sync)
    }
  }, [])

  return offline
}

/**
 * Conecta el orbe con el estado vivo de `AssistantProvider`:
 * - `thinking` mientras hay una consulta en curso (`busy` / turno `pending`)
 * - `error` si el motor está caído (`DOWN`) o falló el último turno
 * - `offline` si no hay conexión o el motor opera sin LLM (`RULES`)
 * - `speaking` brevemente al recibir una respuesta nueva
 * - `listening` al enfocar o pasar el cursor sobre el disparador
 * - `idle` en reposo
 */
export function useAssistantOrbState(interacting = false): AssistantOrbState {
  const { turns, busy, engine, announcement } = useAssistant()
  const browserOffline = useBrowserOffline()
  const lastTurn = turns[turns.length - 1]
  const lastDoneId = lastTurn?.state === 'done' ? lastTurn.id : null

  const mountedDoneRef = useRef<number | null>(lastDoneId)
  const [speaking, setSpeaking] = useState(false)

  useEffect(() => {
    if (lastDoneId === null) {
      mountedDoneRef.current = null
      setSpeaking(false)
      return
    }
    if (mountedDoneRef.current === lastDoneId) return
    mountedDoneRef.current = lastDoneId
    setSpeaking(true)
    const timer = window.setTimeout(() => setSpeaking(false), SPEAKING_DURATION_MS)
    return () => window.clearTimeout(timer)
  }, [lastDoneId])

  const hasPendingTurn = busy || turns.some((turn) => turn.state === 'pending')
  return deriveOrbState({
    busy: hasPendingTurn,
    engine,
    lastTurnState: lastTurn?.state,
    speaking: speaking || announcement === 'Respuesta lista',
    interacting,
    offline: browserOffline,
  })
}

const EYE_OPENING_PATH = 'M 10,50 Q 50,8 90,50 Q 50,92 10,50 Z'
const EYE_OFFLINE_PATH = 'M 10,50 Q 50,48 90,50 Q 50,80 10,50 Z'

/**
 * Orbe PrevIA: ojo óptico encapsulado en una esfera de cristal claro con iris/pupila nítidos y reflejos especulares.
 * Mejora progresivamente con WebGPU si el navegador lo soporta y cae sin errores a CSS/SVG en jsdom.
 */
export function AssistantOrb({ state = 'idle', size = 52, className, style, label }: AssistantOrbProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null)
  const uid = useId().replace(/:/g, '')
  const gpuReady = useOrbWebGpu(canvasRef, state, size >= 20)

  const isError = state === 'error'
  const isOffline = state === 'offline'
  const isThinking = state === 'thinking'

  const eyePath = isOffline ? EYE_OFFLINE_PATH : EYE_OPENING_PATH
  const pupilRadius =
    state === 'listening'
      ? 11.4
      : state === 'speaking'
        ? 10.6
        : isError
          ? 7.2
          : isOffline
            ? 7.8
            : 9.6

  const irisStops = isError
    ? { inner: '#F9CBC6', mid: '#D9534F', outer: '#A5261E', limbus: '#5E1612', accent: '#E0A800' }
    : isOffline
      ? { inner: '#C5D1CA', mid: '#7E9186', outer: '#4D5E54', limbus: '#323F38', accent: '#9DA9A2' }
      : { inner: '#B8EC68', mid: '#8DC63F', outer: '#1E6B2E', limbus: '#12421C', accent: '#E0A800' }

  return (
    <span
      className={className ? `previa-orb ${className}` : 'previa-orb'}
      data-state={state}
      data-gpu-ready={gpuReady ? 'true' : 'false'}
      role={label ? 'img' : undefined}
      aria-label={label}
      aria-hidden={label ? undefined : true}
      style={{
        width: `${size}px`,
        height: `${size}px`,
        ...style,
      }}
    >
      <span className="previa-orb__ring previa-orb__ring--primary" aria-hidden="true" />
      <span className="previa-orb__ring previa-orb__ring--secondary" aria-hidden="true" />

      <span className="previa-orb__core">
        <span className="previa-orb__sphere" aria-hidden="true" />
        <canvas
          ref={canvasRef}
          width={144}
          height={144}
          data-orb-state={state}
          className="previa-orb__canvas"
          aria-hidden="true"
        />

        <svg aria-hidden="true" viewBox="0 0 100 100" className="previa-orb__iris">
          <defs>
            <clipPath id={`previa-eye-clip-${uid}`}>
              <path d={eyePath} />
            </clipPath>

            <radialGradient id={`previa-sclera-${uid}`} cx="50%" cy="54%" r="54%">
              <stop offset="0%" stopColor="#FFFFFF" />
              <stop offset="72%" stopColor="#F2F7F0" />
              <stop offset="100%" stopColor={isError ? '#F4DFDD' : isOffline ? '#DFE5E1' : '#DCEAD7'} />
            </radialGradient>

            <radialGradient id={`previa-iris-${uid}`} cx="50%" cy="48%" r="52%">
              <stop offset="0%" stopColor={irisStops.inner} />
              <stop offset="44%" stopColor={irisStops.mid} />
              <stop offset="82%" stopColor={irisStops.outer} />
              <stop offset="100%" stopColor={irisStops.limbus} />
            </radialGradient>

            <linearGradient id={`previa-lid-shadow-${uid}`} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor={isError ? 'rgba(165,38,30,0.22)' : 'rgba(16,35,26,0.18)'} />
              <stop offset="42%" stopColor="rgba(16,35,26,0)" />
            </linearGradient>

            <linearGradient id={`previa-dome-shine-${uid}`} x1="0" y1="0" x2="0.4" y2="1">
              <stop offset="0%" stopColor="rgba(255,255,255,0.92)" />
              <stop offset="65%" stopColor="rgba(255,255,255,0.18)" />
              <stop offset="100%" stopColor="rgba(255,255,255,0)" />
            </linearGradient>
          </defs>

          {/* Cámara ocular delimitada por párpado superior e inferior */}
          <g clipPath={`url(#previa-eye-clip-${uid})`} className="previa-orb__aperture">
            <rect x="6" y="10" width="88" height="80" fill={`url(#previa-sclera-${uid})`} />

            <g className="previa-orb__gaze">
              {/* Iris con anillo limbal, fibras radiales y anillo dorado PrevIA */}
              <circle cx="50" cy="50" r="22.5" fill={`url(#previa-iris-${uid})`} />
              <circle
                cx="50"
                cy="50"
                r="22"
                fill="none"
                stroke={irisStops.limbus}
                strokeWidth="1.8"
                opacity="0.92"
              />

              {IRIS_FIBERS.map((index) => (
                <line
                  key={index}
                  x1="50"
                  y1="30"
                  x2="50"
                  y2={index % 2 === 0 ? '39.5' : '36'}
                  stroke={index % 4 === 0 ? irisStops.accent : irisStops.limbus}
                  strokeWidth={index % 2 === 0 ? '1.35' : '0.95'}
                  strokeLinecap="round"
                  opacity={index % 4 === 0 ? '0.82' : '0.38'}
                  transform={`rotate(${index * 22.5} 50 50)`}
                />
              ))}

              {/* Collarette dorado de acento */}
              <circle
                cx="50"
                cy="50"
                r="13.2"
                fill="none"
                stroke={isThinking ? '#E0A800' : irisStops.accent}
                strokeWidth={isThinking ? '1.8' : '1.4'}
                opacity={isOffline ? '0.45' : '0.85'}
              />

              {/* Pupila nítida */}
              <g className="previa-orb__pupil">
                <circle cx="50" cy="50" r={pupilRadius} fill="#07130B" />
                <circle
                  cx="50"
                  cy="50"
                  r={pupilRadius}
                  fill="none"
                  stroke={isError ? '#E0A800' : isOffline ? '#7E9186' : '#8DC63F'}
                  strokeWidth="1.2"
                  opacity="0.72"
                />
              </g>
            </g>

            {/* Sombra suave del párpado superior sobre la esclerótica */}
            <rect x="6" y="14" width="88" height="44" fill={`url(#previa-lid-shadow-${uid})`} />
          </g>

          {/* Contorno nítido del ojo */}
          <path
            d={eyePath}
            fill="none"
            stroke={isError ? '#C63228' : isOffline ? '#617168' : '#1E6B2E'}
            strokeWidth="2.4"
            strokeLinejoin="round"
            opacity="0.86"
          />

          {/* Brillos especulares de cristal sobre córnea y cúpula */}
          <path
            d="M 22,28 C 32,14 58,12 74,23 C 60,18 35,20 22,28 Z"
            fill={`url(#previa-dome-shine-${uid})`}
          />
          <circle cx="42" cy="41.5" r="4.8" fill="#FFFFFF" opacity="0.96" />
          <circle cx="58.5" cy="57.5" r="2.1" fill="#FFFFFF" opacity="0.72" />
        </svg>

        <span className="previa-orb__sheen" aria-hidden="true" />
      </span>
    </span>
  )
}

/** Variante conectada al contexto `AssistantProvider` para usar dentro del panel o del dock. */
export function ConnectedAssistantOrb({
  interacting = false,
  ...props
}: Omit<AssistantOrbProps, 'state'> & { interacting?: boolean }) {
  const state = useAssistantOrbState(interacting)
  return <AssistantOrb state={state} {...props} />
}
