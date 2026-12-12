import { useEffect, useLayoutEffect, useRef, type ReactNode } from 'react'
import './Dialog.css'

interface Props {
  labelledBy: string
  onClose: () => void
  /** Mientras es true (envío en curso) no se puede cerrar. */
  busy?: boolean
  /** Clase adicional para variantes (p. ej. el panel del asistente). */
  className?: string
  children: ReactNode
}

/**
 * Diálogo modal con el elemento nativo <dialog>: el navegador atrapa el foco, inertiza el fondo y
 * devuelve el foco al disparador. Esc cierra salvo que haya un envío en curso.
 * Sin dependencias; solo se monta mientras está abierto.
 */
export function Dialog({ labelledBy, onClose, busy = false, className, children }: Props) {
  const ref = useRef<HTMLDialogElement>(null)
  const opener = useRef<Element | null>(document.activeElement)
  const closing = useRef(onClose)
  closing.current = onClose

  useLayoutEffect(() => {
    const dialog = ref.current
    if (!dialog) return
    if (typeof dialog.showModal === 'function') dialog.showModal()
    else dialog.setAttribute('open', '') // entornos sin <dialog> modal (p. ej. pruebas)
    const trigger = opener.current
    return () => {
      if (dialog.open && typeof dialog.close === 'function') dialog.close()
      if (trigger instanceof HTMLElement) trigger.focus()
    }
  }, [])

  useEffect(() => {
    const dialog = ref.current
    if (!dialog) return
    function onKeyDown(event: KeyboardEvent) {
      if (event.key !== 'Escape') return
      event.preventDefault()
      if (!busy) closing.current()
    }
    dialog.addEventListener('keydown', onKeyDown)
    return () => dialog.removeEventListener('keydown', onKeyDown)
  }, [busy])

  return (
    <dialog
      ref={ref}
      className={className ? `dialog ${className}` : 'dialog'}
      aria-labelledby={labelledBy}
      onCancel={(event) => {
        event.preventDefault()
        if (!busy) onClose()
      }}
    >
      {children}
    </dialog>
  )
}
