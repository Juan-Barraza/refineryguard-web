import type { CSSProperties } from 'react'

export type AssistantOrbState = 'idle' | 'listening' | 'thinking' | 'speaking' | 'offline' | 'error'

export interface AssistantOrbProps {
  /** Estado visual del orbe conectado al ciclo del asistente. */
  state?: AssistantOrbState
  /** Diámetro del orbe en píxeles (p. ej. 52 en el dock, 46 en el panel). */
  size?: number
  className?: string
  style?: CSSProperties
  /** Etiqueta accesible opcional; si se omite, el orbe es decorativo (aria-hidden). */
  label?: string
}
