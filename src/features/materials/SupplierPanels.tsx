import { Link } from 'react-router-dom'
import { formatCivilDate, formatCivilDateFull, formatDays, formatInteger } from '../../shared/formatters'
import { ORDER_STATUS_LABEL } from '../../shared/labels'
import type { LeadTime, OpenOrder } from './types'

export function LeadTimePanel({ leadTime }: { leadTime: LeadTime | null }) {
  const rows = leadTime
    ? [
        { key: 'promised', label: 'Plazo prometido', days: leadTime.promisedDays },
        { key: 'avg', label: 'Plazo real promedio', days: leadTime.avgDays },
        { key: 'p90', label: 'Plazo real P90', days: leadTime.p90Days },
      ]
    : []
  const longest = Math.max(1, ...rows.map((row) => row.days))

  return (
    <section className="card detail-card" aria-labelledby="leadtime-title">
      <header className="detail-card__head">
        <h2 id="leadtime-title" className="detail-card__title">Plazos del proveedor</h2>
        {leadTime && <span className="meta-chip">Últimas {leadTime.sample} entregas</span>}
      </header>
      {leadTime ? (
        <dl className="leadtime">
          {rows.map((row) => (
            <div className={`leadtime__row leadtime__row--${row.key}`} key={row.key}>
              <dt>{row.label}</dt>
              <dd>{formatDays(row.days)}</dd>
              <div className="leadtime__track" aria-hidden="true">
                <span style={{ width: `${Math.max(4, (row.days / longest) * 100)}%` }} />
              </div>
            </div>
          ))}
        </dl>
      ) : (
        <p className="panel-empty">Sin entregas registradas</p>
      )}
    </section>
  )
}

/** El año solo aparece cuando difiere del de la primera fecha de la línea. */
function orderDates(order: OpenOrder): string {
  const first = order.promisedDate ?? order.issuedDate
  const year = first?.slice(0, 4)
  const short = (iso: string) => (iso.slice(0, 4) === year ? formatCivilDate(iso) : formatCivilDateFull(iso))
  const eta = order.eta ? short(order.eta) : null
  if (order.promisedDate) return eta ? `Promesa ${formatCivilDate(order.promisedDate)} → ETA ${eta}` : `Promesa ${formatCivilDate(order.promisedDate)}`
  if (order.issuedDate) return eta ? `Emitida ${formatCivilDate(order.issuedDate)} · ETA ${eta}` : `Emitida ${formatCivilDate(order.issuedDate)}`
  if (order.note) return order.note
  return eta ? `ETA ${formatCivilDateFull(order.eta!)}` : 'Sin fechas'
}

export function OpenOrdersPanel({ orders }: { orders: OpenOrder[] }) {
  return (
    <section className="card detail-card" aria-labelledby="orders-title">
      <header className="detail-card__head">
        <h2 id="orders-title" className="detail-card__title">Órdenes abiertas</h2>
        {orders.length > 0 && <Link to="/purchase-orders" className="text-link">Ir a seguimiento →</Link>}
      </header>
      {orders.length > 0 ? (
        <ul className="orders">
          {orders.map((order) => (
            <li className="orders__item" key={order.id}>
              <div className="orders__main">
                <p className="orders__title">
                  {order.kind === 'PO' ? (
                    <Link to={`/purchase-orders/${encodeURIComponent(order.id)}`} className="orders__id orders__link" translate="no">{order.id}</Link>
                  ) : (
                    <span className="orders__id" translate="no">{order.id}</span>
                  )}
                  <span>{formatInteger(order.quantity)} {order.unit}</span>
                </p>
                <p className="orders__dates">{orderDates(order)}</p>
              </div>
              <span className={`order-chip order-chip--${order.status}`}>{ORDER_STATUS_LABEL[order.status]}</span>
            </li>
          ))}
        </ul>
      ) : (
        <p className="panel-empty">Sin órdenes abiertas</p>
      )}
    </section>
  )
}
