import { Area, Bar, CartesianGrid, ComposedChart, Line, ReferenceArea, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { StateCard } from '../../shared/components/StateCard'
import { formatDecimal, formatMonthName, formatMonthTick } from '../../shared/formatters'
import type { MaterialDetail } from './types'

interface Point {
  period: string
  consumption?: number
  demand?: number
  p50?: number
  band?: [number, number]
  p10?: number
  p90?: number
}

function buildData(material: MaterialDetail): Point[] {
  const history: Point[] = material.demand.map(({ period, consumption, demand }) => ({ period, consumption, demand }))
  const forecast: Point[] = (material.forecast ?? []).map(({ period, p10, p50, p90 }) => ({ period, p50, p10, p90, band: [p10, p90] }))
  return [...history, ...forecast]
}

function monthLabel(period: string) {
  return `${formatMonthName(period)} ${period.slice(0, 4)}`
}

function ChartTooltip({ active, payload, label }: { active?: boolean; payload?: Array<{ payload: Point }>; label?: string }) {
  const point = active ? payload?.[0]?.payload : undefined
  if (!point || !label) return null
  const rows: Array<[string, string]> = []
  if (point.consumption != null) rows.push(['Consumo real', formatDecimal(point.consumption)])
  if (point.demand != null) rows.push(['Demanda registrada', formatDecimal(point.demand)])
  if (point.p50 != null) rows.push(['Pronóstico', formatDecimal(point.p50)])
  if (point.p10 != null && point.p90 != null) rows.push(['Banda P10–P90', `${formatDecimal(point.p10)} – ${formatDecimal(point.p90)}`])
  return (
    <div className="chart-tip">
      <p className="chart-tip__title">{monthLabel(label)}</p>
      <dl>
        {rows.map(([name, value]) => (
          <div key={name}><dt>{name}</dt><dd>{value}</dd></div>
        ))}
      </dl>
    </div>
  )
}

const AXIS_TICK = { fontSize: 11, fontFamily: 'var(--font-mono)', fill: 'var(--secundario)' }

export function DemandForecastChart({ material }: { material: MaterialDetail }) {
  const hasHistory = material.demand.length > 0
  const forecast = material.forecast
  const title = 'Demanda vs. consumo y pronóstico'

  if (!hasHistory) {
    return (
      <section className="card chart-card mat-chart" aria-labelledby="demand-title">
        <h2 id="demand-title" className="detail-card__title">{title}</h2>
        <div className="chart-card__empty">
          <StateCard kind="empty" title="Sin historia de consumo" alert={false}>
            Este material todavía no tiene consumo ni demanda registrados, así que no hay nada que graficar ni pronosticar.
          </StateCard>
        </div>
      </section>
    )
  }

  const data = buildData(material)
  const ticks = data.filter((_, index) => index % 6 === 0).map((point) => point.period)
  const top = Math.max(1, ...data.flatMap((p) => [p.consumption ?? 0, p.demand ?? 0, p.p90 ?? 0]))
  const max = Math.ceil(top)
  const last = data[data.length - 1]!.period
  const subtitle = forecast
    ? `${material.demand.length} meses históricos · ${forecast.length} de pronóstico con banda P10–P90`
    : `${material.demand.length} meses históricos`
  const summary = forecast
    ? `Consumo y demanda mensual de ${material.demand.length} meses, más pronóstico de ${forecast.length} meses con banda P10–P90.`
    : `Consumo y demanda mensual de ${material.demand.length} meses. Pronóstico no disponible.`

  return (
    <section className="card chart-card mat-chart" aria-labelledby="demand-title">
      <header className="chart-card__head">
        <div>
          <h2 id="demand-title" className="detail-card__title">{title}</h2>
          <p className="chart-card__sub">{subtitle}</p>
        </div>
        <ul className="chart-legend">
          <li><span className="legend-swatch legend-swatch--bar" aria-hidden="true" />Consumo real</li>
          <li><span className="chart-legend__line legend-line--demand" aria-hidden="true" />Demanda registrada</li>
          {forecast && <li><span className="chart-legend__line legend-line--forecast" aria-hidden="true" />Pronóstico</li>}
          {forecast && <li><span className="legend-swatch legend-swatch--band" aria-hidden="true" />Incertidumbre P10–P90</li>}
        </ul>
      </header>

      <div className="chart-card__plot" role="img" aria-label={`Gráfico. ${summary}`}>
        <ResponsiveContainer width="100%" height={240}>
          <ComposedChart data={data} margin={{ top: 28, right: 16, bottom: 4, left: 0 }}>
            <CartesianGrid vertical={false} stroke="var(--borde)" strokeOpacity={0.7} />
            <XAxis dataKey="period" ticks={ticks} tickFormatter={formatMonthTick} tickLine={false} axisLine={false} tick={AXIS_TICK} tickMargin={12} interval={0} />
            <YAxis domain={[0, max]} allowDecimals={false} tickLine={false} axisLine={false} width={32} tick={AXIS_TICK} />
            {forecast && material.forecastFrom && (
              <ReferenceArea x1={material.forecastFrom} x2={last} fill="var(--oro)" fillOpacity={0.07} stroke="none" />
            )}
            {forecast && <Area dataKey="band" type="monotone" stroke="none" fill="var(--oro)" fillOpacity={0.16} isAnimationActive={false} activeDot={false} />}
            <Bar dataKey="consumption" fill="var(--secundario)" fillOpacity={0.3} radius={[2, 2, 0, 0]} maxBarSize={14} isAnimationActive={false} />
            <Line dataKey="demand" type="linear" stroke="var(--verde-vivo)" strokeWidth={2.5} dot={false} isAnimationActive={false} />
            {forecast && (
              <Line dataKey="p50" type="monotone" stroke="var(--oro)" strokeWidth={2.5} strokeDasharray="5 4" dot={false} isAnimationActive={false} />
            )}
            {forecast && material.forecastFrom && (
              <ReferenceLine
                x={material.forecastFrom}
                stroke="var(--oro)"
                strokeDasharray="2 3"
                label={{ value: 'HOY · PRONÓSTICO', position: 'insideTopRight', fill: 'var(--oro-texto)', fontSize: 11, fontFamily: 'var(--font-mono)', offset: 8 }}
              />
            )}
            <Tooltip content={<ChartTooltip />} cursor={{ stroke: 'var(--borde)' }} />
          </ComposedChart>
        </ResponsiveContainer>
      </div>

      {!forecast && <p className="chart-card__note">Pronóstico no disponible: N/A para este material.</p>}

      {/* Alternativa textual: los mismos valores, mes a mes. */}
      <table className="sr-only">
        <caption>Consumo, demanda y pronóstico por mes ({material.unit})</caption>
        <thead>
          <tr>
            <th scope="col">Mes</th><th scope="col">Consumo real</th><th scope="col">Demanda registrada</th>
            <th scope="col">Pronóstico</th><th scope="col">P10</th><th scope="col">P90</th>
          </tr>
        </thead>
        <tbody>
          {data.map((point) => (
            <tr key={point.period}>
              <th scope="row">{monthLabel(point.period)}</th>
              <td>{point.consumption ?? ''}</td><td>{point.demand ?? ''}</td>
              <td>{point.p50 ?? ''}</td><td>{point.p10 ?? ''}</td><td>{point.p90 ?? ''}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </section>
  )
}
