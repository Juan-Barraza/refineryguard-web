import type { MaterialClass } from '../types/domain'

export const MATERIAL_CLASSES: MaterialClass[] = ['A', 'B', 'C', 'D', 'E']

interface Props {
  value: MaterialClass | undefined
  onChange: (value: MaterialClass | undefined) => void
}

/** Chips «Todas · A–E». Pulsar la clase activa la quita. */
export function ClassChips({ value, onChange }: Props) {
  return (
    <div className="class-chips" role="group" aria-label="Clase de material">
      <span className="eyebrow">Clase</span>
      <button type="button" className="class-chip class-chip--all" aria-pressed={!value} onClick={() => onChange(undefined)}>
        Todas
      </button>
      {MATERIAL_CLASSES.map((option) => (
        <button
          key={option}
          type="button"
          className="class-chip"
          aria-pressed={value === option}
          onClick={() => onChange(value === option ? undefined : option)}
        >
          {option}
        </button>
      ))}
    </div>
  )
}
