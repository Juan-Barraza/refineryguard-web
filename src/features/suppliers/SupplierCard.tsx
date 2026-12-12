import { Link } from 'react-router-dom'
import { formatDaysShort, formatInteger, formatPercent } from '../../shared/formatters'
import { RISK_META } from '../../shared/labels'
import { OtifSparkline } from './OtifSparkline'
import type { SupplierCard as SupplierCardData } from './types'

const SKIP = new Set(['de', 'del', 'la', 'las', 'los', 'y', '&', 'sas', 's.a.s.', 'ltda.'])

/** «Bombas Andinas S.A.S.» → «BA»; «Juntas & Sellos» → «JS». Iniciales de las dos primeras palabras con peso. */
export function monogram(name: string): string {
  const words = name.split(/\s+/).filter((word) => word && !SKIP.has(word.toLowerCase()))
  const letters = (words.length >= 2 ? [words[0]!, words[1]!].map((word) => word[0]!) : [...(words[0] ?? name).slice(0, 2)]).join('')
  return letters.toUpperCase()
}

function Fact({ label, value, tone }: { label: string; value: string; tone?: boolean }) {
  return (
    <div className={`sup-fact${tone ? ' sup-fact--tone' : ''}`}>
      <dt className="eyebrow">{label}</dt>
      <dd>{value}</dd>
    </div>
  )
}

export function SupplierCard({ supplier }: { supplier: SupplierCardData }) {
  const risk = RISK_META[supplier.risk]
  return (
    <li className={`card sup-card sup-card--${supplier.risk}`}>
      <header className="sup-card__head">
        <span className="sup-card__mono" aria-hidden="true">{monogram(supplier.name)}</span>
        <div className="sup-card__id">
          <h2 className="sup-card__name" title={supplier.name}>{supplier.name}</h2>
          <p className="sup-card__city">{supplier.city} · {supplier.homologated ? 'homologado' : 'sin homologar'}</p>
        </div>
        <span className={`risk-chip risk-chip--${supplier.risk}`}>
          <span aria-hidden="true">{risk.icon}</span>
          <span className="sr-only">Riesgo </span>{risk.label}
        </span>
      </header>

      <div className="sup-card__otif">
        <div>
          <p className="eyebrow">OTIF 6 meses</p>
          <p className="sup-card__otif-value">{formatPercent(supplier.otif)}</p>
        </div>
        <OtifSparkline trend={supplier.otifTrend} risk={supplier.risk} />
      </div>

      <dl className="sup-card__facts">
        <Fact label="Prometido" value={formatDaysShort(supplier.promisedLeadDays)} />
        <Fact label="Real" value={formatDaysShort(supplier.actualLeadDays)} tone />
        <Fact label="OC abiertas" value={formatInteger(supplier.openOrders)} />
      </dl>

      <footer className="sup-card__foot">
        <p className="sup-card__codes">
          {supplier.materialCodes.length === 0 ? (
            <span className="sup-card__none">Sin materiales asignados</span>
          ) : (
            supplier.materialCodes.map((code, index) => (
              <span key={code}>
                {index > 0 && <span className="sup-card__sep" aria-hidden="true"> · </span>}
                <Link to={`/materials/${encodeURIComponent(code)}`} translate="no">{code}</Link>
              </span>
            ))
          )}
        </p>
        <Link
          to={`/purchase-orders?view=list&supplier=${encodeURIComponent(supplier.id)}`}
          className="text-link"
          aria-label={`Ver órdenes de ${supplier.name}`}
        >
          Ver órdenes →
        </Link>
      </footer>
    </li>
  )
}
