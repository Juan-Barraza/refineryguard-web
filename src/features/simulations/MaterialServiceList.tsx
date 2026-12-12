import { useState } from 'react'
import { Link } from 'react-router-dom'
import { StateCard } from '../../shared/components/StateCard'
import { formatInteger, formatPercent } from '../../shared/formatters'
import type { MaterialService } from './types'

const VISIBLE = 8
/** Tope al desplegar: una lista de miles de filas no se pinta entera. */
const MAX_EXPANDED = 50

export function MaterialServiceList({ items }: { items: MaterialService[] }) {
  const [expanded, setExpanded] = useState(false)
  const shown = expanded ? items.slice(0, MAX_EXPANDED) : items.slice(0, VISIBLE)
  const hidden = items.length - VISIBLE

  return (
    <section className="card detail-card sim-materials" aria-labelledby="sim-mat-title">
      <header className="detail-card__head">
        <h2 id="sim-mat-title" className="detail-card__title">Servicio por material</h2>
        {items.length > 0 && <span className="sim-materials__cols" aria-hidden="true">ref. → cand.</span>}
      </header>

      {items.length === 0 ? (
        <div className="chart-card__empty">
          <StateCard kind="empty" title="Sin detalle por material" alert={false}>
            La simulación no entregó resultados por material.
          </StateCard>
        </div>
      ) : (
        <>
          <ul className="sim-materials__list">
            {shown.map((item) => (
              <li className="sim-material" key={item.code}>
                <Link to={`/materials/${encodeURIComponent(item.code)}`} className="sim-material__code" translate="no">{item.code}</Link>
                <span className="sim-material__name" title={item.description}>{item.description}</span>
                <span className="sim-material__values">
                  <span className="sr-only">de </span>
                  <span>{formatPercent(item.reference)}</span>
                  <span aria-hidden="true"> → </span>
                  <span className="sr-only"> a </span>
                  <strong>{formatPercent(item.candidate)}</strong>
                </span>
              </li>
            ))}
          </ul>
          {items.length > VISIBLE && (
            <button type="button" className="sim-materials__more" aria-expanded={expanded} onClick={() => setExpanded((value) => !value)}>
              {expanded ? 'Ver menos' : `Ver ${formatInteger(hidden)} más`}
            </button>
          )}
          {expanded && items.length > MAX_EXPANDED && (
            <p className="sim-materials__cap">Mostrando {MAX_EXPANDED} de {formatInteger(items.length)} materiales.</p>
          )}
        </>
      )}
    </section>
  )
}
