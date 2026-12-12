import { useEffect } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import { Pagination } from '../../shared/components/Pagination'
import { Skeleton } from '../../shared/components/Skeleton'
import { StateCard, stateKindForStatus } from '../../shared/components/StateCard'
import { isApiError } from '../../shared/errors/ApiError'
import { formatInteger, formatPercent, formatSignedDays } from '../../shared/formatters'
import { useSession } from '../auth/session'
import { DemoDataToggle } from '../recommendations/DemoDataToggle'
import { SUPPLIERS_PAGE_SIZE, useSuppliers } from './hooks'
import { SupplierCard } from './SupplierCard'
import type { SupplierSummary as SummaryData } from './types'
import './suppliers.css'
import { LoadingRegion } from '../../shared/components/LoadingRegion'

function ageLabel(since: number): string {
  const minutes = Math.max(1, Math.round((Date.now() - since) / 60000))
  return minutes < 60 ? `${minutes} min` : `${Math.round(minutes / 60)} h`
}

function Summary({ summary }: { summary: SummaryData }) {
  const items = [
    { key: 'active', label: 'Proveedores activos', value: formatInteger(summary.activeCount), tone: '' },
    { key: 'otif', label: 'OTIF promedio', value: formatPercent(summary.otifAvg), tone: summary.otifAvg == null ? 'is-na' : 'is-ok' },
    { key: 'gap', label: 'Plazo real vs. prometido', value: formatSignedDays(summary.leadTimeGapDays), tone: summary.leadTimeGapDays == null ? 'is-na' : 'is-alert' },
    { key: 'alt', label: 'Con alternativa homologada', value: `${formatInteger(summary.withAlternative)} de ${formatInteger(summary.total)}`, tone: '' },
  ]
  return (
    <dl className="sup-summary" aria-label="Resumen de proveedores">
      {items.map((item) => (
        <div className="card sup-summary__item" key={item.key}>
          <dt className="eyebrow">{item.label}</dt>
          <dd className={`sup-summary__value ${item.tone}`}>{item.value}</dd>
        </div>
      ))}
    </dl>
  )
}

function PageSkeleton() {
  return (
    <LoadingRegion label="los proveedores" minHeight={560}>
      <div className="sup-summary" aria-hidden="true">
        {[0, 1, 2, 3].map((i) => <div className="card sup-summary__item" key={i}><Skeleton width={120} height={12} /><Skeleton width={90} height={36} /></div>)}
      </div>
      <ul className="sup-grid" aria-hidden="true">
        {[0, 1, 2, 3, 4, 5].map((i) => (
          <li className="card sup-card" key={i}>
            <Skeleton height={40} /><Skeleton height={56} /><Skeleton height={62} /><Skeleton height={16} />
          </li>
        ))}
      </ul>
    </LoadingRegion>
  )
}

/** `/suppliers`: Quién nos abastece y qué tan a tiempo (Figma 09). */
export function SuppliersPage() {
  const [params, setParams] = useSearchParams()
  const navigate = useNavigate()
  const page = Math.max(1, Number.parseInt(params.get('page') ?? '1', 10) || 1)
  const { signOut } = useSession()
  const { data, isPending, isError, error, refetch, dataUpdatedAt } = useSuppliers(page)
  const result = data?.data
  const stale = Boolean(result) && (isError || result?.freshness === 'stale')

  const unauthorized = isApiError(error) && error.status === 401
  useEffect(() => {
    if (unauthorized) signOut()
  }, [unauthorized, signOut])

  function setPage(next: number) {
    const copy = new URLSearchParams(params)
    if (next > 1) copy.set('page', String(next))
    else copy.delete('page')
    setParams(copy)
  }

  return (
    <div className="page-shell sup">
      <header className="page-hero">
        <p className="page-hero__eyebrow">06 — Proveedores</p>
        <h1>Quién nos abastece y qué tan a tiempo</h1>
        <p className="page-hero__lead">Cumplimiento y plazos de cada proveedor homologado.</p>
      </header>

      {stale && (
        <p className="stale-badge sup__stale" role="status">
          Datos de hace {ageLabel(dataUpdatedAt)} · <button type="button" onClick={() => void refetch()}>Reintentar</button>
        </p>
      )}

      {isPending ? (
        <PageSkeleton />
      ) : isError && !result ? (
        <div className="page-shell__state">
          {unauthorized ? (
            <StateCard kind="401" actionLabel="Entrar de nuevo" onAction={signOut} />
          ) : (
            <StateCard kind={stateKindForStatus(isApiError(error) ? error.status : null)} title="No pudimos cargar los proveedores" actionLabel="Reintentar" onAction={() => void refetch()} />
          )}
        </div>
      ) : result && result.total === 0 ? (
        <div className="page-shell__state">
          <StateCard kind="empty" title="Aún no hay proveedores homologados" alert={false} actionLabel="Ver órdenes" onAction={() => navigate('/purchase-orders')}>Cuando Compras homologue un proveedor, aparecerá aquí con su cumplimiento.</StateCard>
        </div>
      ) : result ? (
        <>
          <Summary summary={result.summary} />
          <ul className="sup-grid" aria-label="Proveedores">
            {result.items.map((supplier) => <SupplierCard key={supplier.id} supplier={supplier} />)}
          </ul>
          <Pagination page={page} pageSize={SUPPLIERS_PAGE_SIZE} total={result.total} onPage={setPage} keyboardHint={false} />
        </>
      ) : null}
      <DemoDataToggle />
    </div>
  )
}
