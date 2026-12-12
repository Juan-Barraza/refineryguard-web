import { formatCivilDateFull, formatMonthlyRate, formatQuantity } from '../../shared/formatters'
import type { EvidenceDto } from './types'

export interface EvidenceRow {
  label: string
  value: string
  tone?: 'critical' | 'transit' | 'alert'
}

/** Filas tal como las entrega Core; la interfaz solo las formatea. */
export function evidenceRows(evidence: EvidenceDto, unit: string): EvidenceRow[] {
  const { policy } = evidence
  return [
    {
      label: 'Stock físico',
      value: formatQuantity(evidence.stockOnHand, unit),
      tone: evidence.stockOnHand === 0 ? 'critical' : undefined,
    },
    {
      label: evidence.inTransitRef ? `En tránsito (${evidence.inTransitRef})` : 'En tránsito',
      value: formatQuantity(evidence.inTransit, unit),
      tone: evidence.inTransit ? 'transit' : undefined,
    },
    { label: 'Posición de inventario', value: formatQuantity(evidence.position, unit) },
    {
      label: 'PP / SM de referencia',
      value: policy == null ? 'No aplicable' : `${policy.pp ?? '—'} / ${policy.sm ?? '—'} ${unit}`,
    },
    { label: 'Consumo medio 12 m', value: formatMonthlyRate(evidence.avgMonthlyConsumption, unit) },
    {
      label: 'ETA revisada proveedor',
      value: evidence.supplierEta ? formatCivilDateFull(evidence.supplierEta) : 'Sin evidencia',
      tone: evidence.supplierEta ? 'alert' : undefined,
    },
  ]
}

export function EvidencePanel({ rows }: { rows: EvidenceRow[] }) {
  return (
    <section className="card detail-card" aria-labelledby="evidence-title">
      <h2 id="evidence-title" className="detail-card__title">Evidencia</h2>
      <dl className="evidence">
        {rows.map((row) => (
          <div className="evidence__row" key={row.label}>
            <dt>{row.label}</dt>
            <dd className={`evidence__value${row.tone ? ` evidence__value--${row.tone}` : ''}${row.value === 'Sin evidencia' || row.value === 'No aplicable' ? ' is-empty' : ''}`}>
              {row.value}
            </dd>
          </div>
        ))}
      </dl>
    </section>
  )
}
