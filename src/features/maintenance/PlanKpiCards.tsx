import { Skeleton } from '../../shared/components/Skeleton'
import { formatInteger } from '../../shared/formatters'
import type { PlanKpis } from './types'

const ITEMS = [
  { key: 'planned', label: 'Planificado', note: 'líneas de material' },
  { key: 'reserved', label: 'Reservado', note: 'en bodega' },
  { key: 'transitOnTime', label: 'Tránsito a tiempo', note: 'llega antes de la fecha' },
  { key: 'shortfall', label: 'Faltante', note: 'sin cobertura' },
] as const

export function PlanKpiCards({ kpis }: { kpis: PlanKpis | null }) {
  return (
    <ul className="mt-kpis" aria-label="Resumen de líneas de material de los planes">
      {ITEMS.map((item) => (
        <li className={`card mt-kpi mt-kpi--${item.key}`} key={item.key}>
          <span className="mt-kpi__bar" aria-hidden="true" />
          {kpis ? <p className="mt-kpi__value">{formatInteger(kpis[item.key])}</p> : <Skeleton width={56} height={38} />}
          <p className="mt-kpi__label">{item.label}</p>
          <p className="mt-kpi__note">{item.note}</p>
        </li>
      ))}
    </ul>
  )
}
