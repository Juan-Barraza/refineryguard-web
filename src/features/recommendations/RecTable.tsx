import { Link, useLocation, useNavigate } from 'react-router-dom'
import { Skeleton } from '../../shared/components/Skeleton'
import { useRowKeyboard, type RowKeyboardProps } from '../../shared/hooks/useRowKeyboard'
import { formatCivilDateFull, formatQuantity } from '../../shared/formatters'
import { ACTION_LABEL, RISK_META, STATUS_LABEL } from '../../shared/labels'
import { ArrowRightIcon } from '../../shared/components/icons'
import type { RecommendationListItem } from './types'

interface Props {
  items: RecommendationListItem[]
  busy?: boolean
}

function RecRow({
  item,
  onOpen,
  rowProps,
}: {
  item: RecommendationListItem
  onOpen: () => void
  rowProps: RowKeyboardProps
}) {
  const risk = RISK_META[item.risk]
  return (
    <tr className="rec-row" onClick={onOpen} {...rowProps}>
      <td className="rec-cell rec-cell--material">
        <Link to={`/recommendations/${item.id}`} tabIndex={-1} className="rec-material" title={`${item.materialCode} · ${item.description}`} onClick={(event) => event.stopPropagation()}>
          <span className="rec-material__code">{item.materialCode}</span>
          <span className="rec-material__name">{item.description}</span>
        </Link>
      </td>
      <td className="rec-cell rec-cell--center rec-cell--class" data-label="Clase">
        <span className="sr-only">Clase </span>
        {item.materialClass}
      </td>
      <td className="rec-cell rec-cell--action" data-label="Acción">
        <span className={`action-chip action-chip--${item.action}`}>{ACTION_LABEL[item.action]}</span>
      </td>
      <td className={`rec-cell rec-cell--qty${item.quantity == null ? ' is-empty' : ''}`} data-label="Cantidad">{formatQuantity(item.quantity, item.unit)}</td>
      <td className="rec-cell rec-cell--date" data-label="Fecha límite">{formatCivilDateFull(item.dueDate)}</td>
      <td className="rec-cell rec-cell--center rec-cell--risk" data-label="Riesgo">
        <span className={`risk-chip risk-chip--${item.risk}`}>
          <span aria-hidden="true">{risk.icon}</span> {risk.label}
        </span>
      </td>
      <td className="rec-cell rec-cell--owner" data-label="Responsable" title={item.owner ?? undefined}>{item.owner ?? '—'}</td>
      <td className="rec-cell rec-cell--status" data-label="Estado">
        <span className={`status-chip status-chip--${item.status}`}>{item.coreStatus ? CORE_STATUS[item.coreStatus] ?? STATUS_LABEL[item.status] : STATUS_LABEL[item.status]}</span>
      </td>
      <td className="rec-cell rec-cell--go">
        <span className="rec-go" aria-hidden="true">
          <ArrowRightIcon size={16} />
        </span>
        <span className="sr-only">Abrir {item.id}</span>
      </td>
    </tr>
  )
}

/**
 * Tabla real. Un solo punto de tabulación (la fila activa); ↑/↓ mueven el foco, Home/End saltan,
 * Enter abre. Tab sigue saliendo de la tabla con normalidad.
 */
export function RecTable({ items, busy = false }: Props) {
  const navigate = useNavigate()
  const location = useLocation()

  function open(item: RecommendationListItem) {
    navigate(`/recommendations/${item.id}`, { state: { backSearch: location.search } })
  }

  const keyboard = useRowKeyboard(items, open)

  return (
    <div className="card rec-table-wrap" aria-busy={busy}>
      <div className="rec-table-scroll">
        <table className="rec-table" aria-label="Recomendaciones">
          <colgroup>
            <col className="col-material" />
            <col className="col-class" />
            <col className="col-action" />
            <col className="col-qty" />
            <col className="col-date" />
            <col className="col-risk" />
            <col className="col-owner" />
            <col className="col-status" />
            <col className="col-go" />
          </colgroup>
          <thead>
            <tr>
              <th scope="col">Material</th>
              <th scope="col" className="is-center">Clase</th>
              <th scope="col">Acción</th>
              <th scope="col" className="is-right">Cantidad</th>
              <th scope="col">Fecha límite</th>
              <th scope="col" className="is-center">Riesgo</th>
              <th scope="col">Responsable</th>
              <th scope="col">Estado</th>
              <th scope="col"><span className="sr-only">Abrir</span></th>
            </tr>
          </thead>
          <tbody onKeyDown={keyboard.onKeyDown} className={busy ? 'is-busy' : undefined}>
            {items.map((item, index) => (
              <RecRow key={item.id} item={item} onOpen={() => open(item)} rowProps={keyboard.rowProps(index)} />
            ))}
          </tbody>
        </table>
      </div>
    </div>
  )
}

export function RecTableSkeleton({ rows = 7 }: { rows?: number }) {
  return (
    <div className="card rec-table-wrap" aria-busy="true">
      <p className="rec-loading" aria-hidden="true"><span>Cargando recomendaciones…</span></p>
      <div className="rec-skeleton">
        {Array.from({ length: rows }, (_, i) => (
          <div className="rec-skeleton__row" key={i}>
            <div className="rec-skeleton__main"><Skeleton width={70} height={12} /><Skeleton width="60%" height={16} /></div>
            <Skeleton width={24} height={16} />
            <Skeleton width={96} height={26} radius={999} />
            <Skeleton width={56} height={16} />
            <Skeleton width={88} height={16} />
            <Skeleton width={84} height={26} radius={999} />
            <Skeleton width={120} height={16} />
            <Skeleton width={110} height={26} radius={999} />
          </div>
        ))}
      </div>
    </div>
  )
}

const CORE_STATUS: Record<string,string> = {
  STALE: 'Desactualizada', EXECUTED: 'Ejecutada', ADIN_APPROVED: 'Aprobada por ADIN',
  BUDGET_APPROVED: 'Presupuesto aprobado', TECH_VALIDATED: 'Validada por Ingeniería'
}
