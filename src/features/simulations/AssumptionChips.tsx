import { formatBogotaStamp, formatInteger, formatMonthTick, pluralize } from '../../shared/formatters'
import { COST_SCENARIO_LABEL } from '../../shared/labels'
import type { SimulationAssumptions } from './types'

function periodRange(from: string, to: string): string {
  const [fromTick, toTick] = [formatMonthTick(from), formatMonthTick(to)]
  const sameYear = from.slice(0, 4) === to.slice(0, 4)
  // "ene 27" → "ene"; el año se dice una sola vez cuando es el mismo.
  return sameYear ? `${fromTick.slice(0, 3)}–${toTick.slice(0, 3)} ${to.slice(0, 4)}` : `${fromTick} – ${toTick}`
}

export function AssumptionChips({ assumptions }: { assumptions: SimulationAssumptions }) {
  const items: Array<[string, string]> = [
    ['Horizonte', `${formatInteger(assumptions.horizonMonths)} ${pluralize(assumptions.horizonMonths, 'mes', 'meses')}`],
    ['Escenario de costos', COST_SCENARIO_LABEL[assumptions.costScenario]],
    ['Iteraciones', `n = ${formatInteger(assumptions.iterations)}`],
    ['Semilla', String(assumptions.seed)],
    ['Periodo', periodRange(assumptions.periodFrom, assumptions.periodTo)],
    ['Versión', `analytics v${assumptions.analyticsVersion}`],
  ]
  return (
    <dl className="sim-assumptions" aria-label="Supuestos de la simulación">
      {items.map(([label, value]) => (
        <div className="sim-assumption" key={label}>
          <dt>{label}</dt>
          <dd>{value}</dd>
        </div>
      ))}
    </dl>
  )
}

export function ScenarioBadge({ id, finishedAt }: { id: string; finishedAt: string | null }) {
  return (
    <p className="sim-badge">
      <span aria-hidden="true">◇</span>
      <span>
        Escenario simulado · <span translate="no">{id}</span>
        {finishedAt ? ` · terminado ${formatBogotaStamp(finishedAt)}` : ''}
      </span>
    </p>
  )
}
