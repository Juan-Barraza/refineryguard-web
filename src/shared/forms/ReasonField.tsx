import { FieldMessage } from './FieldMessage'

export const REASON_REQUIRED = 'Escribe el motivo: queda en la auditoría.'

interface Props {
  id: string
  label: string
  value: string
  onChange: (value: string) => void
  onBlur?: () => void
  /** Error visible (el del servidor manda sobre el local). */
  error?: string
  /** Tuvo un error y ya se corrigió. */
  valid?: boolean
  disabled?: boolean
}

/** Campo «Motivo» de los diálogos de acción: etiqueta, texto y mensaje en línea ligado por `aria-describedby`. */
export function ReasonField({ id, label, value, onChange, onBlur, error, valid, disabled }: Props) {
  return (
    <div className="action-dialog__field">
      <label htmlFor={id}>{label}</label>
      <textarea
        id={id}
        className="field-control"
        rows={3}
        name="reason"
        autoComplete="off"
        value={value}
        autoFocus
        required
        aria-invalid={error ? true : undefined}
        aria-describedby={`${id}-msg`}
        data-valid={valid && !error ? 'true' : undefined}
        onChange={(event) => onChange(event.target.value)}
        onBlur={onBlur}
        disabled={disabled}
      />
      <FieldMessage id={`${id}-msg`} error={error} valid={valid} />
    </div>
  )
}
