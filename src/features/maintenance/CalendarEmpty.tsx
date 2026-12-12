import { AlertCircleIcon } from '../../shared/components/icons'

interface Props {
  message: string
  actionLabel?: string
  onAction?: () => void
}

/** Vacío dentro de la tarjeta del calendario: explica qué pasa y, si hay a dónde ir, ofrece la salida. */
export function CalendarEmpty({ message, actionLabel, onAction }: Props) {
  return (
    <div className="cal-empty" role="status">
      <AlertCircleIcon size={20} />
      <p>{message}</p>
      {actionLabel && onAction && (
        <button type="button" className="btn-secondary" onClick={onAction}>{actionLabel}</button>
      )}
    </div>
  )
}
