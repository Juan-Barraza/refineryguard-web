import { formatMonthName, formatPercent } from '../../shared/formatters'
import type { RiskLevel } from '../../shared/types/domain'
import type { OtifPoint } from './types'

const WIDTH = 148
const HEIGHT = 44
const PAD = 5

/** Minigráfica de 6 puntos en SVG. Solo dibuja lo que llega; los meses sin entregas (null) no se inventan. */
export function OtifSparkline({ trend, risk }: { trend: OtifPoint[]; risk: RiskLevel }) {
  const known = trend.map((point, index) => ({ ...point, index })).filter((point): point is OtifPoint & { index: number; otif: number } => point.otif != null)

  if (known.length === 0) {
    return <p className="sup-spark sup-spark--none">Sin entregas en 6 meses</p>
  }

  const values = known.map((point) => point.otif)
  const low = Math.min(...values)
  const high = Math.max(...values)
  const span = Math.max(high - low, 0.08)
  const steps = Math.max(trend.length - 1, 1)
  const coords = known.map((point) => ({
    x: PAD + (point.index / steps) * (WIDTH - PAD * 2),
    y: PAD + (1 - (point.otif - low) / span) * (HEIGHT - PAD * 2),
  }))
  const line = coords.map((c, i) => `${i === 0 ? 'M' : 'L'}${c.x.toFixed(1)} ${c.y.toFixed(1)}`).join(' ')
  const last = coords[coords.length - 1]!
  const first = coords[0]!
  const area = `${line} L${last.x.toFixed(1)} ${HEIGHT} L${first.x.toFixed(1)} ${HEIGHT} Z`
  const summary = known.map((point) => `${formatMonthName(point.period)} ${formatPercent(point.otif)}`).join(', ')

  return (
    <div className={`sup-spark sup-spark--${risk}`}>
      <svg viewBox={`0 0 ${WIDTH} ${HEIGHT}`} width={WIDTH} height={HEIGHT} aria-hidden="true" focusable="false">
        <path className="sup-spark__area" d={area} />
        <path className="sup-spark__line" d={line} />
        <circle className="sup-spark__dot" cx={last.x} cy={last.y} r="3.5" />
      </svg>
      <span className="sr-only">OTIF por mes: {summary}.</span>
    </div>
  )
}
