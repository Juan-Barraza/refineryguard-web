import type { ReactNode } from 'react'
import {
  formatCopMillionsOrNA,
  formatIntegerOrNA,
  formatPercent,
  formatPp,
  formatSignedCopMillions,
  formatSignedInteger,
} from '../../shared/formatters'
import type { PolicyResult } from './types'

type Metric = keyof PolicyResult

/** Qué dirección es mejor para cada indicador. La UI solo colorea; la cifra del delta la entrega Core. */
export const BETTER_WHEN: Record<Metric, 'higher' | 'lower'> = {
  serviceLevel: 'higher',
  shortfallMaterialMonths: 'lower',
  avgCapitalCop: 'lower',
  hypotheticalCostCop: 'lower',
}

const METRICS: Array<{ key: Metric; label: string; simulated: boolean; value: (v: number | null) => string; delta: (v: number | null) => string }> = [
  { key: 'serviceLevel', label: 'Nivel de servicio', simulated: false, value: formatPercent, delta: formatPp },
  { key: 'shortfallMaterialMonths', label: 'Materiales-mes con faltante', simulated: false, value: formatIntegerOrNA, delta: formatSignedInteger },
  { key: 'avgCapitalCop', label: 'Capital medio', simulated: true, value: formatCopMillionsOrNA, delta: formatSignedCopMillions },
  { key: 'hypotheticalCostCop', label: 'Costo hipotético total', simulated: true, value: formatCopMillionsOrNA, delta: formatSignedCopMillions },
]

export type DeltaTone = 'better' | 'worse' | 'neutral'

export function deltaTone(metric: Metric, delta: number | null): DeltaTone {
  if (delta == null || delta === 0) return 'neutral'
  const good = BETTER_WHEN[metric] === 'higher' ? delta > 0 : delta < 0
  return good ? 'better' : 'worse'
}

const TONE_TEXT: Record<DeltaTone, string> = { better: 'mejora', worse: 'empeora', neutral: 'sin cambio' }

function Card({ side, title, tag, caption, children }: { side: 'ref' | 'cand'; title: string; tag: string; caption: string; children: ReactNode }) {
  return (
    <article className={`card sim-card sim-card--${side}`}>
      <header className="sim-card__head">
        <div className="sim-card__title">
          <span className="sim-card__tag">{tag}</span>
          <h2>{title}</h2>
        </div>
        <p>{caption}</p>
      </header>
      <dl className="sim-card__rows">{children}</dl>
    </article>
  )
}

function Rows({ result }: { result: PolicyResult }) {
  return (
    <>
      {METRICS.map((metric) => {
        const value = result[metric.key]
        return (
          <div className="sim-metric" key={metric.key}>
            <dt className="eyebrow">{metric.label}</dt>
            <dd className={value == null ? 'is-na' : undefined}>
              {metric.value(value)}
              {metric.simulated && <span className="sr-only"> (simulado)</span>}
            </dd>
          </div>
        )
      })}
    </>
  )
}

interface Props {
  reference: PolicyResult
  candidate: PolicyResult
  delta: PolicyResult
}

export function PolicyComparison({ reference, candidate, delta }: Props) {
  return (
    <section className="sim-compare" aria-label="Referencia frente a candidata">
      <Card side="ref" title="Referencia" tag="Actual" caption="PP/SM vigentes en SAP · política actual">
        <Rows result={reference} />
      </Card>

      <div className="sim-mid" role="group" aria-label="Diferencia de la candidata frente a la referencia">
        <span className="sim-mid__vs" aria-hidden="true">VS</span>
        <ul className="sim-mid__list">
          {METRICS.map((metric) => {
            const value = delta[metric.key]
            const tone = deltaTone(metric.key, value)
            return (
              <li className="sim-mid__item" key={metric.key}>
                <span className="sr-only">{metric.label}: </span>
                <span className={`sim-delta sim-delta--${tone}`}>{metric.delta(value)}</span>
                <span className="sr-only"> ({TONE_TEXT[tone]})</span>
              </li>
            )
          })}
        </ul>
      </div>

      <Card side="cand" title="Candidata" tag="Propuesta" caption="PP/SM propuestos por Analytics">
        <Rows result={candidate} />
      </Card>
    </section>
  )
}
