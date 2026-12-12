import { FieldMessage } from '../../shared/forms/FieldMessage'

interface Props {
  id: string
  label: string
  value: string
  unit: string | null
  onChange: (value: string) => void
  error?: string
  valid?: boolean
  onBlur?: () => void
  disabled?: boolean
}

/** Cantidad con la unidad del material como sufijo. Acepta coma decimal; el error va en línea, ligado con `aria-describedby`. */
export function QuantityField({ id, label, value, unit, onChange, onBlur, error, valid, disabled }: Props) {
  const hintId = `${id}-hint`
  return (
    <div className="pc-field">
      <label htmlFor={id}>{label}</label>
      <div className={`pc-qty${error ? ' has-error' : valid ? ' is-valid' : ''}`}>
        <input
          id={id}
          name="quantity"
          type="text"
          inputMode="decimal"
          autoComplete="off"
          spellCheck={false}
          value={value}
          disabled={disabled}
          aria-invalid={error ? true : undefined}
          aria-describedby={hintId}
          onChange={(event) => onChange(event.target.value)}
          onBlur={onBlur}
        />
        {unit && <span className="pc-qty__unit" translate="no" aria-hidden="true">{unit}</span>}
      </div>
      <FieldMessage id={hintId} error={error} valid={valid} hint="Solo cantidades positivas · unidad del material" />
    </div>
  )
}
