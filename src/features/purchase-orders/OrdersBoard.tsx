import { useState } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import { Pagination } from '../../shared/components/Pagination'
import { Skeleton } from '../../shared/components/Skeleton'
import { StateCard, stateKindForStatus } from '../../shared/components/StateCard'
import { isApiError } from '../../shared/errors/ApiError'
import { formatInteger } from '../../shared/formatters'
import { PO_STAGE_LABEL } from '../../shared/labels'
import { OrderCard } from './OrderCard'
import { OrdersTable, type ListRow } from './OrdersTable'
import { usePurchaseOrders } from './hooks'
import type { BoardColumn } from './types'
import { LoadingRegion } from '../../shared/components/LoadingRegion'

const COLLAPSED = 2
/** Tope de tarjetas al desplegar una columna: más allá, la lista paginada es la vista adecuada. */
const MAX_EXPANDED = 30
const PAGE_SIZE = 10
type View = 'board' | 'list'

function Column({ column, currentId, onList }: { column: BoardColumn; currentId?: string; onList: () => void }) {
  const [expanded, setExpanded] = useState(false)
  const shown = expanded ? column.items.slice(0, MAX_EXPANDED) : column.items.slice(0, COLLAPSED)
  const hidden = column.items.length - COLLAPSED
  const label = PO_STAGE_LABEL[column.stage]
  return (
    <section className={`po-col po-col--${column.stage}`} aria-label={`${label}, ${formatInteger(column.total)} órdenes`}>
      <header className="po-col__head">
        <h3><span className="po-col__dot" aria-hidden="true" />{label}</h3>
        <span className="po-col__count">{formatInteger(column.total)}</span>
      </header>
      {column.items.length === 0 ? (
        <p className="po-col__empty">Sin órdenes en este hito</p>
      ) : (
        <ul className="po-col__list">
          {shown.map((item) => <OrderCard key={item.id} item={item} current={item.id === currentId} />)}
        </ul>
      )}
      {expanded && column.items.length > MAX_EXPANDED && (
        <p className="po-col__cap">
          Mostrando {MAX_EXPANDED} de {formatInteger(column.items.length)} ·{' '}
          <button type="button" onClick={onList}>Ver todas en Lista</button>
        </p>
      )}
      {hidden > 0 && (
        <button type="button" className="po-col__more" aria-expanded={expanded} onClick={() => setExpanded((value) => !value)}>
          {expanded ? 'Ver menos' : `Ver ${formatInteger(hidden)} más`}
        </button>
      )}
    </section>
  )
}

function BoardSkeleton() {
  return (
    <LoadingRegion label="las órdenes" minHeight={360} className="po-board">
      {[0, 1, 2, 3].map((i) => (
        <div className="po-col" key={i} aria-hidden="true">
          <Skeleton width={120} height={16} />
          <Skeleton height={104} radius={12} />
          <Skeleton height={104} radius={12} />
        </div>
      ))}
    </LoadingRegion>
  )
}

function ageLabel(since: number): string {
  const minutes = Math.max(1, Math.round((Date.now() - since) / 60000))
  return minutes < 60 ? `${minutes} min` : `${Math.round(minutes / 60)} h`
}

/** «Todas las órdenes por hito»: selector Tablero/Lista (en la URL) y la orden abierta resaltada. */
export function OrdersBoard({ currentId, headingLevel = 2 }: { currentId?: string; headingLevel?: 1 | 2 }) {
  const [params, setParams] = useSearchParams()
  const navigate = useNavigate()
  const view: View = params.get('view') === 'list' ? 'list' : 'board'
  const page = Math.max(1, Number.parseInt(params.get('page') ?? '1', 10) || 1)
  const { data, isPending, isError, error, refetch, dataUpdatedAt } = usePurchaseOrders()
  const Heading = headingLevel === 1 ? 'h1' : 'h2'

  function setView(next: View) {
    const copy = new URLSearchParams(params)
    if (next === 'list') copy.set('view', 'list')
    else copy.delete('view')
    copy.delete('page')
    // El filtro de proveedor solo existe en la Lista: al cambiar de vista se quita.
    copy.delete('supplier')
    setParams(copy, { replace: true })
  }

  function clearSupplier() {
    const copy = new URLSearchParams(params)
    copy.delete('supplier')
    copy.delete('page')
    setParams(copy, { replace: true })
  }

  function setPage(next: number) {
    const copy = new URLSearchParams(params)
    if (next > 1) copy.set('page', String(next))
    else copy.delete('page')
    setParams(copy)
  }

  const board = data?.data
  const supplierId = view === 'list' ? params.get('supplier') : null
  const allRows: ListRow[] = board ? board.columns.flatMap((column) => column.items.map((item) => ({ ...item, stage: column.stage }))) : []
  const rows = supplierId ? allRows.filter((row) => row.supplierId === supplierId) : allRows
  const supplierName = supplierId ? allRows.find((row) => row.supplierId === supplierId)?.supplierName ?? supplierId : null
  const total = board ? board.columns.reduce((sum, column) => sum + column.total, 0) : 0
  const stale = Boolean(board) && (isError || board?.freshness === 'stale')

  return (
    <section className="po-all" aria-labelledby="po-all-title">
      <header className="po-all__head">
        <Heading id="po-all-title" className="po-all__title">Todas las órdenes por hito</Heading>
        <div className="po-switch" role="group" aria-label="Vista de las órdenes">
          <button type="button" aria-pressed={view === 'board'} onClick={() => setView('board')}>Tablero</button>
          <button type="button" aria-pressed={view === 'list'} onClick={() => setView('list')}>Lista</button>
        </div>
      </header>

      {stale && (
        <p className="stale-badge po-all__stale" role="status">
          Datos de hace {ageLabel(dataUpdatedAt)} · <button type="button" onClick={() => void refetch()}>Reintentar</button>
        </p>
      )}

      {isPending ? (
        <BoardSkeleton />
      ) : isError && !board ? (
        <div className="po-all__state">
          <StateCard kind={stateKindForStatus(isApiError(error) ? error.status : null)} title="No pudimos cargar las órdenes" actionLabel="Reintentar" onAction={() => void refetch()} />
        </div>
      ) : board && total === 0 ? (
        <div className="po-all__state">
          <StateCard kind="empty" title="No hay órdenes abiertas" alert={false} actionLabel="Ver recomendaciones" onAction={() => navigate('/recommendations')}>
            Cuando Compras emita una orden, aparecerá aquí por hito.
          </StateCard>
        </div>
      ) : board && view === 'board' ? (
        <div className="po-board">
          {board.columns.map((column) => <Column key={column.stage} column={column} currentId={currentId} onList={() => setView('list')} />)}
        </div>
      ) : board ? (
        <div className="po-list">
          {supplierName && (
            <p className="po-filter">
              <span className="eyebrow">Filtro</span>
              <span className="po-filter__chip">
                Proveedor: <strong title={supplierName}>{supplierName}</strong>
                <button type="button" onClick={clearSupplier} aria-label={`Quitar el filtro de proveedor ${supplierName}`}>✕</button>
              </span>
            </p>
          )}
          {rows.length === 0 && supplierName ? (
            <div className="po-all__state">
              <StateCard kind="filtered" title="Este proveedor no tiene órdenes abiertas" alert={false} primary actionLabel="Ver todas las órdenes" onAction={clearSupplier}>
                Cuando Compras emita una orden con este proveedor, aparecerá aquí.
              </StateCard>
            </div>
          ) : (
            <>
              <OrdersTable rows={rows.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE)} currentId={currentId} />
              <Pagination page={page} pageSize={PAGE_SIZE} total={rows.length} onPage={setPage} />
            </>
          )}
        </div>
      ) : null}
    </section>
  )
}
