import { Link, useNavigate } from 'react-router-dom'
import { formatQuantity } from '../../shared/formatters'
import { useRowKeyboard } from '../../shared/hooks/useRowKeyboard'
import { PO_STAGE_LABEL } from '../../shared/labels'
import { StatusChip } from './OrderCard'
import type { BoardItem, PurchaseOrderStage } from './types'

export interface ListRow extends BoardItem {
  stage: PurchaseOrderStage
}

/** Vista «Lista»: una fila por orden, abrible con teclado (↑↓ Home End Enter). */
export function OrdersTable({ rows, currentId }: { rows: ListRow[]; currentId?: string }) {
  const navigate = useNavigate()
  const open = (row: ListRow) => navigate(`/purchase-orders/${encodeURIComponent(row.id)}`)
  const keyboard = useRowKeyboard(rows, open)

  return (
    <div className="card po-table-wrap">
      <div className="po-table-scroll">
        <table className="po-table" aria-label="Órdenes de compra">
          <thead>
            <tr>
              <th scope="col">OC</th>
              <th scope="col">Proveedor</th>
              <th scope="col">Material</th>
              <th scope="col" className="is-right">Cantidad</th>
              <th scope="col">Hito</th>
              <th scope="col">Estado</th>
              <th scope="col">Nota</th>
            </tr>
          </thead>
          <tbody onKeyDown={keyboard.onKeyDown}>
            {rows.map((row, index) => (
              <tr key={row.id} className={`po-row${row.id === currentId ? ' is-current' : ''}`} onClick={() => open(row)} {...keyboard.rowProps(index)}>
                <td className="po-cell po-cell--id" data-label="OC">
                  <Link to={`/purchase-orders/${encodeURIComponent(row.id)}`} tabIndex={-1} className="po-cell__link" translate="no" onClick={(event) => event.stopPropagation()}>{row.id}</Link>
                </td>
                <td className="po-cell po-cell--supplier" data-label="Proveedor" title={row.supplierName}>{row.supplierName}</td>
                <td className="po-cell po-cell--code" data-label="Material" translate="no">{row.materialCode}</td>
                <td className="po-cell po-cell--num" data-label="Cantidad">{formatQuantity(row.quantity, row.unit)}</td>
                <td className="po-cell po-cell--stage" data-label="Hito">{PO_STAGE_LABEL[row.stage]}</td>
                <td className="po-cell po-cell--status" data-label="Estado"><StatusChip status={row.status} /></td>
                <td className="po-cell po-cell--note" data-label="Nota" title={row.note}>{row.note}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  )
}
