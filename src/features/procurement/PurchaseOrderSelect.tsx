import { Skeleton } from '../../shared/components/Skeleton'
import { FieldMessage } from '../../shared/forms/FieldMessage'
import { formatMovementQuantity } from './format'
import type { ReceivableOrder } from './hooks'

interface Props {
  id: string
  materialCode: string | null
  orders: ReceivableOrder[]
  loading: boolean
  onRetry?: () => void
  value: string
  onChange: (orderId: string) => void
  error?: string
  valid?: boolean
  onBlur?: () => void
  disabled?: boolean
}

export function PurchaseOrderSelect({
  id, materialCode, orders, loading, onRetry, value, onChange, onBlur, error, valid, disabled,
}: Props) {
  const hintId = `${id}-hint`
  const empty = materialCode && !loading && !onRetry && orders.length === 0
  const shown = onRetry ? 'No pudimos cargar las órdenes.' : empty || loading ? undefined : error
  const selected = orders.find((order) => order.id === value)
  let hint: string | undefined
  if (!materialCode) hint = 'Elige primero el material.'
  else if (loading) hint = 'Consultando órdenes pendientes…'
  else if (empty) hint = `${materialCode} no tiene órdenes por recibir. Elige otro material.`
  else if (selected) hint = `Por recibir · ${formatMovementQuantity(selected.quantity, selected.unit)}`
  else hint = 'Selecciona la orden de la entrega.'

  return (
    <div className="pc-field">
      <label htmlFor={id}>Orden de compra</label>
      {loading ? (
        <Skeleton height={46} radius={12} />
      ) : (
        <select
          id={id}
          name="purchaseOrderId"
          className="pc-select"
          value={value}
          disabled={disabled || !materialCode || !!onRetry || orders.length === 0}
          aria-invalid={shown ? true : undefined}
          aria-describedby={hintId}
          onChange={(event) => onChange(event.target.value)}
          onBlur={onBlur}
        >
          {!value && <option value="" disabled>{orders.length ? 'Elige una orden' : '—'}</option>}
          {orders.map((order) => (
            <option key={order.id} value={order.id}>
              {order.id} · {order.supplierName} · {formatMovementQuantity(order.quantity, order.unit)}
            </option>
          ))}
        </select>
      )}
      <FieldMessage id={hintId} error={shown} valid={valid && !!selected && !loading} hint={hint}>
        {onRetry && <button type="button" className="pc-link" onClick={onRetry}>Reintentar</button>}
      </FieldMessage>
    </div>
  )
}
