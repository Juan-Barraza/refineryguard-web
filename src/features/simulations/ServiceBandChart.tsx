import { Area, CartesianGrid, ComposedChart, Line, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { StateCard } from '../../shared/components/StateCard'
import { formatMonthName, formatPercent } from '../../shared/formatters'
import type { MonthlyService } from './types'

interface Point {
  period: string
  refMedian: number | null
  refBand: [number, number] | null
  candMedian: number | null
  candBand: [number, number] | null
}

function toPoints(monthly: MonthlyService[]): Point[] {
  return monthly.map(({ period, reference, candidate }) => ({
    period,
    refMedian: reference?.p50 ?? null,
    refBand: reference ? [reference.p10, reference.p90] : null,
    candMedian: candidate?.p50 ?? null,
    candBand: candidate ? [candidate.p10, candidate.p90] : null,
  }))
}

/** "2027-03" → "mar" (eje del gráfico: los 12 meses de un solo año). */
function monthShort(period: string): string {
  return formatMonthName(period).slice(0, 3)
}

function monthLabel(period: string) {
  return `${formatMonthName(period)} ${period.slice(0, 4)}`
}

const AXIS_TICK = { fontSize: 11, fontFamily: 'var(--font-mono)', fill: 'var(--secundario)' }

function Tip({ active, payload, label }: { active?: boolean; payload?: Array<{ payload: Point }>; label?: string }) {
  const point = active ? payload?.[0]?.payload : undefined
  if (!point || !label) return null
  const range = (band: [number, number] | null) => (band ? `${formatPercent(band[0])} – ${formatPercent(band[1])}` : 'N/A')
  return (
    <div className="chart-tip">
      <p className="chart-tip__title">{monthLabel(label)}</p>
      <dl>
        <div><dt>Referencia</dt><dd>{formatPercent(point.refMedian)}</dd></div>
        <div><dt>Banda P10–P90</dt><dd>{range(point.refBand)}</dd></div>
        <div><dt>Candidata</dt><dd>{formatPercent(point.candMedian)}</dd></div>
        <div><dt>Banda P10–P90</dt><dd>{range(point.candBand)}</dd></div>
      </dl>
    </div>
  )
}

export function ServiceBandChart({ monthly }: { monthly: MonthlyService[] }) {
  const title = 'Nivel de servicio mensual simulado (mediana y P10–P90)'

  if (monthly.length === 0) {
    return (
      <section className="card chart-card sim-chart" aria-labelledby="sim-chart-title">
        <h2 id="sim-chart-title" className="detail-card__title">{title}</h2>
        <div className="chart-card__empty">
          <StateCard kind="empty" title="Sin serie mensual" alert={false}>
            La simulación no entregó resultados por mes, así que no hay nada que graficar.
          </StateCard>
        </div>
      </section>
    )
  }

  const data = toPoints(monthly)
  const lows = data.flatMap((p) => [p.refBand?.[0], p.candBand?.[0]]).filter((v): v is number => v != null)
  const floor = Math.min(0.8, Math.floor(Math.min(...lows, 0.8) * 20) / 20)
  const summary = `Nivel de servicio simulado de ${data.length} meses para la referencia y la candidata, con banda P10–P90.`

  return (
    <section className="card chart-card sim-chart" aria-labelledby="sim-chart-title">
      <header className="chart-card__head">
        <h2 id="sim-chart-title" className="detail-card__title">{title}</h2>
        <ul className="chart-legend">
          <li><span className="chart-legend__line sim-legend--ref" aria-hidden="true" />Referencia</li>
          <li><span className="chart-legend__line sim-legend--cand" aria-hidden="true" />Candidata</li>
        </ul>
      </header>

      <div className="chart-card__plot" role="img" aria-label={`Gráfico. ${summary}`}>
        <ResponsiveContainer width="100%" height={260}>
          <ComposedChart data={data} margin={{ top: 12, right: 16, bottom: 4, left: 0 }}>
            <CartesianGrid vertical={false} stroke="var(--borde)" strokeOpacity={0.7} />
            <XAxis dataKey="period" tickFormatter={monthShort} tickLine={false} axisLine={false} tick={AXIS_TICK} tickMargin={12} interval={0} />
            <YAxis domain={[floor, 1]} ticks={ticksFor(floor)} tickFormatter={(v: number) => `${Math.round(v * 100)}%`} tickLine={false} axisLine={false} width={44} tick={AXIS_TICK} />
            <Area dataKey="refBand" type="linear" stroke="none" fill="var(--secundario)" fillOpacity={0.12} isAnimationActive={false} activeDot={false} />
            <Area dataKey="candBand" type="linear" stroke="none" fill="var(--oro)" fillOpacity={0.18} isAnimationActive={false} activeDot={false} />
            <Line dataKey="refMedian" type="linear" stroke="var(--secundario)" strokeOpacity={0.65} strokeWidth={2} dot={false} isAnimationActive={false} />
            <Line dataKey="candMedian" type="linear" stroke="var(--oro)" strokeWidth={2.5} dot={{ r: 3.5, fill: 'var(--superficie)', stroke: 'var(--oro)', strokeWidth: 2 }} isAnimationActive={false} />
            <Tooltip content={<Tip />} cursor={{ stroke: 'var(--borde)' }} />
          </ComposedChart>
        </ResponsiveContainer>
      </div>

      {/* Alternativa textual: los mismos valores, mes a mes. */}
      <table className="sr-only">
        <caption>Nivel de servicio simulado por mes</caption>
        <thead>
          <tr>
            <th scope="col">Mes</th>
            <th scope="col">Referencia P10</th><th scope="col">Referencia mediana</th><th scope="col">Referencia P90</th>
            <th scope="col">Candidata P10</th><th scope="col">Candidata mediana</th><th scope="col">Candidata P90</th>
          </tr>
        </thead>
        <tbody>
          {monthly.map(({ period, reference, candidate }) => (
            <tr key={period}>
              <th scope="row">{monthLabel(period)}</th>
              <td>{formatPercent(reference?.p10)}</td><td>{formatPercent(reference?.p50)}</td><td>{formatPercent(reference?.p90)}</td>
              <td>{formatPercent(candidate?.p10)}</td><td>{formatPercent(candidate?.p50)}</td><td>{formatPercent(candidate?.p90)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </section>
  )
}

function ticksFor(floor: number): number[] {
  const ticks: number[] = []
  for (let v = floor; v <= 1.0001; v += 0.05) ticks.push(Math.round(v * 100) / 100)
  return ticks
}
