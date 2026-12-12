import { Link } from 'react-router-dom'
import { formatQuantity } from '../../shared/formatters'
import { PO_STATUS_LABEL } from '../../shared/labels'
import type { BoardItem } from './types'

export function StatusChip({ status }: { status: BoardItem['status'] }) {
  return <span className={`po-chip po-chip--${status}`}>{PO_STATUS_LABEL[status]}</span>
}

export function OrderCard({ item, current }: { item: BoardItem; current: boolean }) {
  return (
    <li>
      <Link to={`/purchase-orders/${encodeURIComponent(item.id)}`} className={`po-card${current ? ' is-current' : ''}`} aria-current={current ? 'page' : undefined}>
        <span className="po-card__top">
          <span className="po-card__id" translate="no">{item.id}</span>
          <StatusChip status={item.status} />
        </span>
        <span className="po-card__supplier" title={item.supplierName}>{item.supplierName}</span>
        <span className="po-card__material"><span translate="no">{item.materialCode}</span> · {formatQuantity(item.quantity, item.unit)}</span>
        <span className="po-card__note" title={item.note}><span aria-hidden="true">◷</span> {item.note}</span>
      </Link>
    </li>
  )
}
