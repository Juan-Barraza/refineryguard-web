import type { ReactNode } from 'react'
import { AlertCircleIcon, CheckIcon } from '../components/icons'

interface Props {
  id: string
  /** Error visible (local o del servidor). */
  error?: string
  /** Ayuda que se muestra mientras no hay error. */
  hint?: string
  /** El campo tuvo un error y ya se corrigió. */
  valid?: boolean
  /** Acción pegada al texto (p. ej. «Reintentar»). */
  children?: ReactNode
}

/**
 * Un único mensaje por campo (ayuda, error o «corregido»). Es una región `aria-live="polite"`: se anuncia
 * cuando cambia, no en cada tecla. Reserva su alto para que aparecer o desaparecer no mueva el formulario.
 */
export function FieldMessage({ id, error, hint, valid, children }: Props) {
  const text = error ?? (valid ? 'Corregido' : hint)
  const tone = error ? 'error' : valid ? 'valid' : 'hint'
  return (
    <p id={id} className={`field-message${tone === 'hint' ? '' : ` field-message--${tone}`}`} aria-live="polite">
      {error && <AlertCircleIcon size={14} />}
      {!error && valid && <CheckIcon size={14} />}
      {text && <span>{text}</span>}
      {children}
    </p>
  )
}
