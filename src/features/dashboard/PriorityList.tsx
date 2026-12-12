import type { CSSProperties } from 'react'
import { Link } from 'react-router-dom'
import { bogotaCivilDate, formatCivilDate, formatCivilDateFull } from '../../shared/formatters'
import { ACTION_LABEL, RISK_META } from '../../shared/labels'
import type { PriorityItem } from './types'

interface Props {
  readRecommendations?:boolean
  items: PriorityItem[]
  totalCritical: number
  /** Fecha de corte (timestamp) para marcar "Hoy". */
  asOf: string
}

export function PriorityList({ items, totalCritical, asOf, readRecommendations=true }: Props) {
  const today = bogotaCivilDate(asOf)

  return (
    <section
      className="card panel dash-reveal"
      style={{ '--reveal-delay': '220ms' } as CSSProperties}
      aria-labelledby="priorities-title"
    >
      <header className="panel__head">
        <h2 id="priorities-title">Prioridades de hoy</h2>
        {readRecommendations&&<Link to="/recommendations" className="panel__link">
          Ver las {totalCritical} →
        </Link>}
      </header>

      {items.length === 0 ? (
        <p className="panel__empty">{readRecommendations?'No hay prioridades pendientes para hoy.':'Tu rol permite consultar el inventario en Materiales.'}</p>
      ) : (
        <ul className="priorities">
          {items.map((item) => {
            const risk = RISK_META[item.risk]
            const isToday = item.dueDate === today
            const fullDate = item.dueDate ? formatCivilDateFull(item.dueDate) : undefined

            return (
              <li key={item.code} className="priority-item">
                <Link
                  to={`/recommendations?q=${encodeURIComponent(item.code)}`}
                  className={`priority priority--${item.risk}`}
                  aria-label={`${item.code} ${item.description}, ${ACTION_LABEL[item.action]}, riesgo ${risk.label.toLowerCase()}, ${item.dueDate == null ? 'sin fecha' : isToday ? 'para hoy' : fullDate}`}
                >
                  <span className={`priority__bar priority__bar--${item.risk}`} aria-hidden="true" />
                  <div className="priority__material">
                    <span className="priority__code">{item.code}</span>
                    <span className="priority__name" title={item.description}>
                      {item.description}
                    </span>
                  </div>
                  <span className={`action-chip action-chip--${item.action}`}>{ACTION_LABEL[item.action]}</span>
                  <span className={`risk-chip risk-chip--${item.risk}`}>
                    <span aria-hidden="true">{risk.icon}</span> {risk.label}
                  </span>
                  {item.dueDate == null ? (
                    <span className="priority__date priority__date--empty">Sin fecha</span>
                  ) : isToday ? (
                    <time dateTime={item.dueDate} title={fullDate} className="priority__date priority__date--today">
                      Hoy
                    </time>
                  ) : (
                    <time dateTime={item.dueDate} title={fullDate} className="priority__date">
                      {formatCivilDate(item.dueDate)}
                    </time>
                  )}
                </Link>
              </li>
            )
          })}
        </ul>
      )}
    </section>
  )
}
