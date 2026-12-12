import { Workbook } from '../operations/CoreActions'
import { useEffect, useMemo } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import { Pagination } from '../../shared/components/Pagination'
import { StateCard, stateKindForStatus } from '../../shared/components/StateCard'
import { useToast } from '../../shared/components/Toast'
import { isApiError } from '../../shared/errors/ApiError'
import { formatInteger, pluralize } from '../../shared/formatters'
import { useDebouncedSearch } from '../../shared/hooks/useDebouncedSearch'
import { useSession } from '../auth/session'
import { DemoDataToggle } from '../recommendations/DemoDataToggle'
import { hasActiveFilters, parseQuery, toParams } from './filters'
import { useMaterials, useMaterialsExport } from './hooks'
import { MaterialFilters } from './MaterialFilters'
import { MaterialTable, MaterialTableSkeleton } from './MaterialTable'
import type { MaterialQuery } from './types'
import './materials.css'
import { LoadingRegion } from '../../shared/components/LoadingRegion'

function Hero({ total }: { total: number | null }) {
  return (
    <section className="mats__hero">
      <p className="mats__eyebrow">03 — Catálogo de materiales</p>
      <h1>
        {total == null
          ? 'Materiales críticos'
          : `${formatInteger(total)} ${pluralize(total, 'material crítico', 'materiales críticos')}`}
      </h1>
      <p className="mats__lead">Stock físico, tránsito y posición, siempre por separado.</p>
    </section>
  )
}

function ageLabel(since: number): string {
  const minutes = Math.max(1, Math.round((Date.now() - since) / 60000))
  return minutes < 60 ? `${minutes} min` : `${Math.round(minutes / 60)} h`
}

export function MaterialsPage() {
  const [params, setParams] = useSearchParams()
  const query = useMemo(() => parseQuery(params), [params])
  const navigate = useNavigate()
  const { signOut } = useSession()
  const { show } = useToast()
  const { data, isPending, isError, error, refetch, isFetching, isPlaceholderData, dataUpdatedAt } = useMaterials(query)
  const exporter = useMaterialsExport(query)

  function update(patch: Partial<MaterialQuery>, replace = false) {
    setParams(toParams({ ...query, page: 1, ...patch }), { replace })
  }

  const [search, setSearch, resetSearch] = useDebouncedSearch(query.q, (q) => update({ q }, true))

  const result = data?.data
  const failed = isError && !result
  const stale = Boolean(result) && (isError || result?.freshness === 'stale')

  // 401: se cierra la sesión y el login devuelve a esta URL con sus filtros.
  const unauthorized = isApiError(error) && error.status === 401
  useEffect(() => {
    if (unauthorized) signOut()
  }, [unauthorized, signOut])

  const filtered = hasActiveFilters(query)

  function clearFilters() {
    resetSearch()
    setParams(new URLSearchParams())
  }

  function runExport() {
    if (exporter.isPending) return
    exporter.mutate(undefined, {
      onSuccess: ({ count, truncated }) =>
        show({
          message: truncated
            ? `Exportamos las primeras ${formatInteger(count)} filas. Filtra para acotar el archivo.`
            : `Archivo listo: ${formatInteger(count)} ${pluralize(count, 'material', 'materiales')}.`,
        }),
      onError: () => show({ message: 'No pudimos generar el archivo.', actionLabel: 'Reintentar', onAction: runExport }),
    })
  }

  if (isPending && !result) {
    return (
      <div className="mats">
        <Hero total={null} />
        <LoadingRegion label="los materiales" minHeight={640}>
          <div className="mats__tablezone"><MaterialTableSkeleton /></div>
        </LoadingRegion>
      </div>
    )
  }

  if (failed) {
    const status = isApiError(error) ? error.status : null
    const kind = stateKindForStatus(status)
    return (
      <div className="mats">
        <Hero total={null} />
        <div className="mats__state">
          {kind === '401' ? (
            <StateCard kind="401" actionLabel="Entrar de nuevo" onAction={signOut} />
          ) : kind === '403' ? (
            <StateCard kind="403" primary actionLabel="Ir al Centro de mando" onAction={() => navigate('/dashboard')} />
          ) : (
            <StateCard kind={kind} title="No pudimos cargar los materiales" actionLabel="Reintentar" onAction={() => void refetch()} />
          )}
        </div>
      </div>
    )
  }

  const page = result!
  const catalogEmpty = page.catalogTotal === 0

  return (
    <div className="mats">
      <Hero total={page.catalogTotal} />

      <MaterialFilters
        materialClass={query.materialClass}
        onClass={(materialClass) => update({ materialClass })}
        search={search}
        onSearch={setSearch}
        sort={query.sort}
        onSort={(sort) => update({ sort })}
        exporting={exporter.isPending}
        canExport={page.total > 0}
        onExport={runExport}
      />

      <div className="mats__tablezone">
        {stale && (
          <p className="stale-badge" role="status">
            Datos de hace {ageLabel(isError ? dataUpdatedAt : new Date(page.asOf).getTime())} ·{' '}
            <button type="button" onClick={() => void refetch()}>Reintentar</button>
          </p>
        )}
        {page.items.length === 0 ? (
          <div className="mats__state">
            {catalogEmpty ? (
              <StateCard kind="empty" title="El catálogo está vacío" actionLabel="Ir al Centro de mando" onAction={() => navigate('/dashboard')}>
                Todavía no hay materiales en el catálogo.
              </StateCard>
            ) : (
              <StateCard kind="filtered" title="No hay materiales con estos filtros" primary actionLabel="Limpiar filtros" onAction={clearFilters}>
                {query.q
                  ? `Ningún material coincide con «${query.q}». Prueba otra búsqueda o limpia los filtros.`
                  : 'Ningún material coincide con los filtros. Limpia los filtros para ver todos.'}
              </StateCard>
            )}
          </div>
        ) : (
          <>
            <MaterialTable items={page.items} busy={isFetching && isPlaceholderData} />
            <Pagination page={page.page} pageSize={page.pageSize} total={page.total} onPage={(next) => update({ page: next })} />
          </>
        )}
      </div>

      <Workbook />
      <DemoDataToggle />
      <p className="sr-only" aria-live="polite">{`${formatInteger(page.total)} materiales`}</p>
    </div>
  )
}
