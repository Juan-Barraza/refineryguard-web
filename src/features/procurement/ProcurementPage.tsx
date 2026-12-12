import { useEffect } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import { LockIcon } from '../../shared/components/icons'
import { Pagination } from '../../shared/components/Pagination'
import { Skeleton } from '../../shared/components/Skeleton'
import { StateCard, stateKindForStatus } from '../../shared/components/StateCard'
import { isApiError } from '../../shared/errors/ApiError'
import { useSession } from '../auth/session'
import { DemoDataToggle } from '../recommendations/DemoDataToggle'
import { MOVEMENTS_PAGE_SIZE, useMovements } from './hooks'
import { MovementForm } from './MovementForm'
import { MovementsTable } from './MovementsTable'
import { canRegisterMovement } from './permissions'
import './procurement.css'
import { LoadingRegion } from '../../shared/components/LoadingRegion'

function ageLabel(since: number): string {
  const minutes = Math.max(1, Math.round((Date.now() - since) / 60000))
  return minutes < 60 ? `${minutes} min` : `${Math.round(minutes / 60)} h`
}

function TableSkeleton() {
  return (
    <LoadingRegion label="los movimientos" minHeight={260}>
      <div className="pc-skeleton-rows" aria-hidden="true">
        {Array.from({ length: 5 }, (_, i) => <Skeleton key={i} height={40} radius={8} />)}
      </div>
    </LoadingRegion>
  )
}

/** Lleva el foco al primer campo del formulario de registro (el buscador de material). */
function focusForm() {
  const target = document.querySelector<HTMLElement>('.pc-form [role="combobox"], .pc-form input')
  target?.scrollIntoView({ block: 'center' })
  target?.focus()
}

function MovementsSection({ canRegister }: { canRegister: boolean }) {
  const navigate = useNavigate()
  const [params, setParams] = useSearchParams()
  const page = Math.max(1, Number.parseInt(params.get('page') ?? '1', 10) || 1)
  const { signOut } = useSession()
  const { data, isPending, isError, error, refetch, dataUpdatedAt } = useMovements(page)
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
    <section className="card pc-movements" aria-labelledby="pc-movements-title">
      <header className="pc-movements__head">
        <h2 id="pc-movements-title">Últimos movimientos</h2>
        <span className="pc-audit" title="Disponible cuando Core publique la auditoría">Auditoría completa →</span>
      </header>

      {stale && (
        <p className="stale-badge pc-movements__stale" role="status">
          Datos de hace {ageLabel(dataUpdatedAt)} · <button type="button" onClick={() => void refetch()}>Reintentar</button>
        </p>
      )}

      {isPending ? (
        <TableSkeleton />
      ) : isError && !result ? (
        unauthorized ? (
          <StateCard kind="401" actionLabel="Entrar de nuevo" onAction={signOut} />
        ) : (
          <StateCard kind={stateKindForStatus(isApiError(error) ? error.status : null)} title="No pudimos cargar los movimientos" actionLabel="Reintentar" onAction={() => void refetch()} />
        )
      ) : result && result.total === 0 ? (
        canRegister ? (
          <StateCard kind="empty" title="Aún no hay movimientos" alert={false} primary actionLabel="Registrar el primero" onAction={focusForm}>
            Cuando Bodega registre una recepción o un consumo, aparecerá aquí.
          </StateCard>
        ) : (
          <StateCard kind="empty" title="Aún no hay movimientos" alert={false} actionLabel="Ver materiales" onAction={() => navigate('/materials')}>
            Cuando Bodega registre una recepción o un consumo, aparecerá aquí.
          </StateCard>
        )
      ) : result ? (
        <>
          <MovementsTable rows={result.items} />
          <div className="pc-movements__pager">
            <Pagination page={page} pageSize={MOVEMENTS_PAGE_SIZE} total={result.total} onPage={setPage} keyboardHint={false} />
          </div>
        </>
      ) : null}
    </section>
  )
}

/** `/procurement`: Recepción y consumo en bodega (Figma 11). Solo Bodega registra; los demás roles consultan. */
export function ProcurementPage() {
  const { session } = useSession()
  const canRegister = Boolean(session && canRegisterMovement(session.role))

  return (
    <div className="page-shell pc">
      <header className="page-hero">
        <p className="page-hero__eyebrow">08 — Abastecimiento</p>
        <h1>Recepción y consumo en bodega</h1>
        <p className="page-hero__lead">
          {canRegister ? 'Registra recepciones y consumos. El saldo lo confirma Core.' : 'Recepciones y consumos de bodega. El saldo lo confirma Core.'}
        </p>
      </header>

      {canRegister ? (
        <MovementForm />
      ) : (
        <p className="card pc-readonly" role="note">
          <LockIcon size={16} /> Los movimientos los registra Bodega. Aquí puedes consultarlos.
        </p>
      )}

      <MovementsSection canRegister={canRegister} />
      <DemoDataToggle />
    </div>
  )
}
