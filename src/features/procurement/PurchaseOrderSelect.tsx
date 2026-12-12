import { useEffect, useMemo } from 'react'
import { Skeleton } from '../../shared/components/Skeleton'
import { FieldMessage } from '../../shared/forms/FieldMessage'
import { formatMovementQuantity } from './format'
import { usePurchaseOrders } from '../purchase-orders/hooks'
import type { BoardItem } from '../purchase-orders/types'

/** Órdenes del material que están en tránsito o por recibir, tal como las lista el tablero de compras. */
export function useReceivableOrders(materialCode: string | null) {
  const query = usePurchaseOrders()
  const orders = useMemo<BoardItem[]>(() => {
    if (!materialCode) return []
    return (query.data?.data.columns ?? [])
      .filter((column) => column.stage === 'IN_TRANSIT' || column.stage === 'TO_RECEIVE')
      .flatMap((column) => column.items)
      .filter((item) => item.materialCode === materialCode)
  }, [query.data, materialCode])
  return { orders, isPending: query.isPending, isError: query.isError, refetch: query.refetch }
}

interface Props {
  id: string
  materialCode: string | null
  value: string
  onChange: (orderId: string) => void
  error?: string
  valid?: boolean
  onBlur?: () => void
  disabled?: boolean
}

/** Elige la orden de compra que se recibe. Si el material tiene una sola (o ninguna elegida todavía), deja la primera. */
export function PurchaseOrderSelect({ id, materialCode, value, onChange, onBlur, error, valid, disabled }: Props) {
  const { orders, isPending, isError, refetch } = useReceivableOrders(materialCode)
  const hintId = `${id}-hint`

  useEffect(() => {
    if (!materialCode || isPending) return
    if (orders.length > 0 && !orders.some((order) => order.id === value)) onChange(orders[0]!.id)
    if (orders.length === 0 && value) onChange('')
  }, [materialCode, orders, isPending, value, onChange])

  let hint: string | null = null
  if (!materialCode) hint = 'Elige primero el material.'
  else if (isError) hint = 'No pudimos cargar las órdenes.'
  else if (!isPending && orders.length === 0) hint = 'Este material no tiene órdenes por recibir.'

  // Si el material no tiene órdenes por recibir, el motivo real es ese, no «elige una».
  const shown = error && materialCode && !isPending && orders.length === 0 ? 'Este material no tiene órdenes por recibir.' : error

  return (
    <div className="pc-field">
      <label htmlFor={id}>Orden de compra</label>
      {materialCode && isPending ? (
        <Skeleton height={46} radius={12} />
      ) : (
        <select
          id={id}
          name="purchaseOrderId"
          className="pc-select"
          value={value}
          disabled={disabled || !materialCode || orders.length === 0}
          aria-invalid={shown ? true : undefined}
          aria-describedby={hintId}
          onChange={(event) => onChange(event.target.value)}
          onBlur={onBlur}
        >
          {orders.length === 0 && <option value="">—</option>}
          {orders.map((order) => (
            <option key={order.id} value={order.id}>
              {order.id} · {order.supplierName} · {formatMovementQuantity(order.quantity, order.unit)}
            </option>
          ))}
        </select>
      )}
      <FieldMessage id={hintId} error={shown ?? (isError ? 'No pudimos cargar las órdenes.' : undefined)} valid={valid} hint={hint ?? undefined}>
        {isError && <button type="button" className="pc-link" onClick={() => void refetch()}>Reintentar</button>}
      </FieldMessage>
    </div>
  )
}
