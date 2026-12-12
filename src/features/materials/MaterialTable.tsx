import { Link, useLocation, useNavigate } from 'react-router-dom'
import { ArrowRightIcon } from '../../shared/components/icons'
import { Skeleton } from '../../shared/components/Skeleton'
import { formatInteger } from '../../shared/formatters'
import { useRowKeyboard, type RowKeyboardProps } from '../../shared/hooks/useRowKeyboard'
import { RISK_META } from '../../shared/labels'
import { SuggestionCell } from './SuggestionCell'
import type { MaterialListItem } from './types'

interface Props {
  items: MaterialListItem[]
  busy?: boolean
}

function policyText(item: MaterialListItem): string {
  if (item.policy) return `${formatInteger(item.policy.pp)} / ${formatInteger(item.policy.sm)}`
  return item.materialClass === 'D' || item.materialClass === 'E' ? 'N/A (D/E)' : '—'
}

function MaterialRow({ item, onOpen, rowProps }: { item: MaterialListItem; onOpen: () => void; rowProps: RowKeyboardProps }) {
  const risk = RISK_META[item.risk]
  return (
    <tr className="mat-row" onClick={onOpen} {...rowProps}>
      <td className="mat-cell mat-cell--material">
        <Link
          to={`/materials/${encodeURIComponent(item.code)}`}
          tabIndex={-1}
          className="mat-material"
          title={`${item.code} · ${item.description}`}
          onClick={(event) => event.stopPropagation()}
        >
          <span className="mat-material__code" translate="no">{item.code}</span>
          <span className="mat-material__name">{item.description}</span>
        </Link>
      </td>
      <td className="mat-cell mat-cell--center mat-cell--class" data-label="Clase">
        <span className="sr-only">Clase </span>
        {item.materialClass}
      </td>
      <td className="mat-cell mat-cell--center mat-cell--unit" data-label="Unidad">
        <span className="unit-pill">{item.unit}</span>
      </td>
      <td className={`mat-cell mat-cell--num mat-cell--stock${item.stockOnHand === 0 ? ' is-zero' : ''}`} data-label="Stock físico">
        {formatInteger(item.stockOnHand)}
        {item.stockOnHand === 0 && <span className="sr-only"> agotado</span>}
      </td>
      <td className={`mat-cell mat-cell--num mat-cell--transit${item.inTransit > 0 ? ' has-transit' : ''}`} data-label="Tránsito">{formatInteger(item.inTransit)}</td>
      <td className="mat-cell mat-cell--num mat-cell--position" data-label="Posición">{formatInteger(item.position)}</td>
      <td className="mat-cell mat-cell--center mat-cell--policy" data-label="PP / SM">{policyText(item)}</td>
      <td className="mat-cell mat-cell--num mat-cell--suggestion" data-label="Compra sugerida">
        <SuggestionCell suggestion={item.suggestion} />
      </td>
      <td className="mat-cell mat-cell--center mat-cell--risk" data-label="Riesgo">
        <span className={`risk-chip risk-chip--${item.risk}`}>
          <span aria-hidden="true">{risk.icon}</span> {risk.label}
        </span>
      </td>
      <td className="mat-cell mat-cell--go">
        <span className="mat-go" aria-hidden="true">
          <ArrowRightIcon size={16} />
        </span>
        <span className="sr-only">Abrir {item.code}</span>
      </td>
    </tr>
  )
}

export function MaterialTable({ items, busy = false }: Props) {
  const navigate = useNavigate()
  const location = useLocation()

  function open(item: MaterialListItem) {
    navigate(`/materials/${encodeURIComponent(item.code)}`, { state: { backSearch: location.search } })
  }

  const keyboard = useRowKeyboard(items, open)

  return (
    <div className="card mat-table-wrap" aria-busy={busy}>
      <div className="mat-table-scroll">
        <table className="mat-table" aria-label="Materiales">
          <colgroup>
            <col className="mcol-material" />
            <col className="mcol-class" />
            <col className="mcol-unit" />
            <col className="mcol-stock" />
            <col className="mcol-transit" />
            <col className="mcol-position" />
            <col className="mcol-policy" />
            <col className="mcol-suggestion" />
            <col className="mcol-risk" />
            <col className="mcol-go" />
          </colgroup>
          <thead>
            <tr>
              <th scope="col">Material</th>
              <th scope="col" className="is-center">Clase</th>
              <th scope="col" className="is-center">Unidad</th>
              <th scope="col" className="is-right">Stock físico</th>
              <th scope="col" className="is-right">Tránsito</th>
              <th scope="col" className="is-right">Posición</th>
              <th scope="col" className="is-center">PP / SM</th>
              <th scope="col" className="is-right">Compra sugerida</th>
              <th scope="col" className="is-center">Riesgo</th>
              <th scope="col"><span className="sr-only">Abrir</span></th>
            </tr>
          </thead>
          <tbody onKeyDown={keyboard.onKeyDown} className={busy ? 'is-busy' : undefined}>
            {items.map((item, index) => (
              <MaterialRow key={item.code} item={item} onOpen={() => open(item)} rowProps={keyboard.rowProps(index)} />
            ))}
          </tbody>
        </table>
      </div>
    </div>
  )
}

export function MaterialTableSkeleton({ rows = 10 }: { rows?: number }) {
  return (
    <div className="card mat-table-wrap" aria-busy="true">
      <p className="mat-loading" aria-hidden="true"><span>Cargando materiales…</span></p>
      <div className="mat-skeleton">
        {Array.from({ length: rows }, (_, i) => (
          <div className="mat-skeleton__row" key={i}>
            <div className="mat-skeleton__main"><Skeleton width={70} height={12} /><Skeleton width="60%" height={16} /></div>
            <Skeleton width={20} height={16} />
            <Skeleton width={48} height={24} radius={999} />
            <Skeleton width={36} height={16} />
            <Skeleton width={36} height={16} />
            <Skeleton width={36} height={16} />
            <Skeleton width={56} height={16} />
            <Skeleton width={56} height={16} />
            <Skeleton width={84} height={26} radius={999} />
          </div>
        ))}
      </div>
    </div>
  )
}
