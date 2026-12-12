import { ACTION_LABEL } from '../../shared/labels'
import { formatInteger } from '../../shared/formatters'
import type { ActionType } from '../../shared/types/domain'
import { ACTIONS } from './filters'

interface Props {
  summary: Record<ActionType, number>
  active: ActionType | undefined
  onSelect: (action: ActionType | undefined) => void
}

/** Resumen por acción, tal como lo entrega Core. Cada tarjeta filtra la tabla. */
export function ActionSummary({ summary, active, onSelect }: Props) {
  return (
    <section className="action-summary" aria-label="Resumen por acción">
      {ACTIONS.map((action) => {
        const selected = active === action
        return (
          <button
            key={action}
            type="button"
            className={`card action-card action-card--${action}${selected ? ' is-selected' : ''}`}
            aria-pressed={selected}
            onClick={() => onSelect(selected ? undefined : action)}
          >
            <span className="action-card__count">{formatInteger(summary[action])}</span>
            <span className="action-card__label">{ACTION_LABEL[action]}</span>
          </button>
        )
      })}
    </section>
  )
}
