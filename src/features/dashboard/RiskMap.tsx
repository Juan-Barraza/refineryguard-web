import type { CSSProperties } from 'react'
import { Link } from 'react-router-dom'
import { formatInteger, formatPercent, pluralize } from '../../shared/formatters'
import { RISK_META } from '../../shared/labels'
import type { RiskLevel, RiskRow } from './types'

const LEVELS: RiskLevel[] = ['critical', 'high', 'medium', 'low']

function intensityFor(count: number, colMax: number): 0 | 1 | 2 | 3 | 4 {
  if (count <= 0 || colMax <= 0) return 0
  const ratio = count / colMax
  if (ratio >= 0.85) return 4
  if (ratio >= 0.55) return 3
  if (ratio >= 0.25) return 2
  return 1
}

export function RiskMap({ rows,readRecommendations=true }: { rows: RiskRow[]; readRecommendations?:boolean }) {
  const target=readRecommendations?'/recommendations':'/materials'
  const columnMax: Record<RiskLevel, number> = {
    critical: Math.max(0, ...rows.map((r) => r.critical)),
    high: Math.max(0, ...rows.map((r) => r.high)),
    medium: Math.max(0, ...rows.map((r) => r.medium)),
    low: Math.max(0, ...rows.map((r) => r.low)),
  }

  return (
    <section
      className="card panel dash-reveal"
      style={{ '--reveal-delay': '180ms' } as CSSProperties}
      aria-labelledby="risk-map-title"
    >
      <header className="panel__head">
        <h2 id="risk-map-title">Mapa de riesgo por clase</h2>
        <div className="heatmap-scale" aria-hidden="true" title="Intensidad relativa por nivel de riesgo">
          <span className="heatmap-scale__label">Menor</span>
          <span className="heatmap-scale__stops">
            <span className="heatmap-scale__stop heatmap-scale__stop--1" />
            <span className="heatmap-scale__stop heatmap-scale__stop--2" />
            <span className="heatmap-scale__stop heatmap-scale__stop--3" />
            <span className="heatmap-scale__stop heatmap-scale__stop--4" />
          </span>
          <span className="heatmap-scale__label">Mayor</span>
        </div>
      </header>

      {rows.length === 0 ? (
        <p className="panel__empty">Sin datos de riesgo por clase.</p>
      ) : (
        <div className="risk-map" role="table" aria-label="Mapa de calor de materiales por clase y nivel de riesgo">
          <div className="risk-map__row risk-map__row--head" role="row">
            <span className="risk-map__corner" role="presentation">Clase</span>
            {LEVELS.map((level) => (
              <span key={level} className={`risk-map__col risk-map__col--${level}`} role="columnheader">
                <span aria-hidden="true">{RISK_META[level].icon}</span> {RISK_META[level].label}
              </span>
            ))}
          </div>

          {rows.map((row) => (
            <div className="risk-map__row" role="row" key={row.materialClass}>
              <div className="risk-map__class" role="rowheader">
                <Link
                  to={`${target}?class=${row.materialClass}`}
                  className="risk-map__class-link"
                  aria-label={`${readRecommendations?'Ver recomendaciones':'Ver materiales'} de clase ${row.materialClass} (${formatInteger(row.total)} ${pluralize(row.total, 'material', 'materiales')})`}
                >
                  <strong>Clase {row.materialClass}</strong>
                  <small>{formatInteger(row.total)} mat.</small>
                </Link>
              </div>

              {LEVELS.map((level) => {
                const count = row[level]
                const intensity = intensityFor(count, columnMax[level])
                const share = row.total > 0 ? count / row.total : 0
                const shareLabel = formatPercent(share)
                const cellAria = `Clase ${row.materialClass}, riesgo ${RISK_META[level].label.toLowerCase()}: ${formatInteger(count)} ${pluralize(count, 'material', 'materiales')}${row.total > 0 ? ` (${shareLabel})` : ''}`

                if (count <= 0) {
                  return (
                    <div key={level} role="cell" className="risk-map__cell-wrap">
                      <span
                        className="risk-cell risk-cell--empty"
                        data-level={level}
                        data-intensity="0"
                        aria-label={cellAria}
                      >
                        <span className="risk-cell__count">0</span>
                      </span>
                    </div>
                  )
                }

                const href = `${target}?class=${encodeURIComponent(row.materialClass)}&risk=${encodeURIComponent(level)}`

                return (
                  <div key={level} role="cell" className="risk-map__cell-wrap">
                    <Link
                      to={href}
                      className={`risk-cell risk-cell--interactive risk-cell--${level}`}
                      data-level={level}
                      data-intensity={intensity}
                      aria-label={`${cellAria}. ${readRecommendations?'Filtrar en recomendaciones':'Ver materiales'}`}
                      title={`${cellAria} — ${readRecommendations?'Ver en recomendaciones':'Ver materiales'}`}
                    >
                      <span className="risk-cell__count">{formatInteger(count)}</span>
                      <span className="risk-cell__share">{shareLabel}</span>
                    </Link>
                  </div>
                )
              })}
            </div>
          ))}
        </div>
      )}
    </section>
  )
}
