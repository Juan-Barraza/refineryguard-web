import { CartesianGrid, Line, LineChart, ReferenceArea, ReferenceLine, ResponsiveContainer, XAxis, YAxis } from 'recharts'
import { formatCivilDate, formatCivilDateFull } from '../../shared/formatters'
import { StateCard } from '../../shared/components/StateCard'
import type { ProjectionSeries, StockProjection } from './types'

const COLOR: Record<ProjectionSeries['key'], string> = {
  physical: 'var(--texto)',
  withOrder: 'var(--transito)',
  expedited: 'var(--verde-vivo)',
  safety: 'var(--oro)',
}

const TICKS = [1, 7, 14, 21, 28]

function alternativeRows(projection: StockProjection) {
  const rows: number[] = []
  projection.days.forEach((_, index) => {
    const changed = projection.series.some((s) => index === 0 || s.values[index] !== s.values[index - 1])
    if (changed || index === projection.days.length - 1) rows.push(index)
  })
  return rows
}

export function StockProjectionChart({ projection }: { projection: StockProjection | null }) {
  if (!projection) {
    return (
      <section className="card chart-card" aria-labelledby="chart-title">
        <h2 id="chart-title" className="detail-card__title">Stock proyectado vs. necesidad del plan</h2>
        <div className="chart-card__empty">
          <StateCard kind="empty" title="Sin proyección para este material" alert={false}>
            Core no entregó una proyección de stock para esta recomendación.
          </StateCard>
        </div>
      </section>
    )
  }

  const data = projection.days.map((date, index) => {
    const point: Record<string, number | string> = { date }
    projection.series.forEach((s) => { point[s.key] = s.values[index]! })
    return point
  })
  const ticks = projection.days.filter((_, i) => TICKS.includes(i + 1))
  const max = Math.max(1, ...projection.series.flatMap((s) => s.values))
  const yTicks = Array.from({ length: max + 1 }, (_, i) => i)
  const legend = projection.series.filter((s) => s.key !== 'expedited')
  const summary = [
    projection.note?.text,
    projection.planNeed ? `${projection.planNeed.label}: ${formatCivilDateFull(projection.planNeed.date)}` : null,
    projection.gap?.label,
  ].filter(Boolean).join('. ')

  return (
    <section className="card chart-card" aria-labelledby="chart-title">
      <header className="chart-card__head">
        <h2 id="chart-title" className="detail-card__title">Stock proyectado vs. necesidad del plan</h2>
        <ul className="chart-legend">
          {legend.map((s) => (
            <li key={s.key}>
              <span className={`chart-legend__line chart-legend__line--${s.key}`} aria-hidden="true" />
              {s.label}
            </li>
          ))}
          {projection.planNeed && (
            <li>
              <svg className="chart-legend__tri" width="10" height="9" viewBox="0 0 10 9" aria-hidden="true"><path d="M0 0h10L5 9z" fill="currentColor" /></svg>
              {projection.planNeed.label}
            </li>
          )}
        </ul>
      </header>

      <div className="chart-card__plot" role="img" aria-label={`Gráfico de stock proyectado. ${summary}`}>
        <ResponsiveContainer width="100%" height={240}>
          <LineChart data={data} margin={{ top: 28, right: 16, bottom: 4, left: 0 }}>
            <CartesianGrid vertical={false} stroke="var(--borde)" strokeOpacity={0.6} />
            <XAxis
              dataKey="date"
              ticks={ticks}
              tickFormatter={(value: string) => formatCivilDate(value)}
              tickLine={false}
              axisLine={false}
              tick={{ fontSize: 11, fontFamily: 'var(--font-mono)', fill: 'var(--secundario)' }}
              tickMargin={12}
            />
            <YAxis
              ticks={yTicks}
              domain={[0, max]}
              allowDecimals={false}
              tickLine={false}
              axisLine={false}
              width={32}
              tick={{ fontSize: 11, fontFamily: 'var(--font-mono)', fill: 'var(--secundario)' }}
            />
            {projection.gap && (
              <ReferenceArea
                x1={projection.gap.from}
                x2={projection.gap.to}
                fill="var(--critico)"
                fillOpacity={0.08}
                stroke="none"
                label={{ value: projection.gap.label, position: 'insideTopLeft', fill: 'var(--critico)', fontSize: 12 }}
              />
            )}
            {projection.note && (
              <ReferenceLine
                x={projection.note.date}
                stroke="var(--transito)"
                strokeOpacity={0.5}
                strokeDasharray="3 3"
                label={{ value: projection.note.text, position: 'insideTopRight', fill: 'var(--ok)', fontSize: 12, offset: 8 }}
              />
            )}
            {projection.planNeed && (
              <ReferenceLine
                x={projection.planNeed.date}
                stroke="var(--critico)"
                strokeDasharray="2 3"
                strokeWidth={1.5}
                label={(props: { viewBox?: { x?: number; y?: number } }) => (
                  <path d="M-6 0h12L0 10z" transform={`translate(${props.viewBox?.x ?? 0} ${(props.viewBox?.y ?? 0) - 14})`} fill="var(--critico)" />
                )}
              />
            )}
            {projection.series.map((s) => (
              <Line
                key={s.key}
                dataKey={s.key}
                type="stepAfter"
                stroke={COLOR[s.key]}
                strokeWidth={s.key === 'physical' ? 3 : 2.5}
                strokeDasharray={s.key === 'withOrder' ? '4 4' : undefined}
                dot={false}
                isAnimationActive={false}
              />
            ))}
          </LineChart>
        </ResponsiveContainer>
      </div>

      {/* Alternativa textual: los mismos datos, en los días en que algo cambia. */}
      <table className="sr-only">
        <caption>Stock proyectado por fecha ({projection.unit})</caption>
        <thead>
          <tr>
            <th scope="col">Fecha</th>
            {projection.series.map((s) => <th scope="col" key={s.key}>{s.label}</th>)}
          </tr>
        </thead>
        <tbody>
          {alternativeRows(projection).map((index) => (
            <tr key={projection.days[index]}>
              <th scope="row">{formatCivilDateFull(projection.days[index])}</th>
              {projection.series.map((s) => <td key={s.key}>{s.values[index]}</td>)}
            </tr>
          ))}
        </tbody>
      </table>
      <p className="sr-only">{summary}</p>
    </section>
  )
}
