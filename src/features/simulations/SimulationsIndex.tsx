import { Navigate, useNavigate } from 'react-router-dom'
import { Skeleton } from '../../shared/components/Skeleton'
import { StateCard } from '../../shared/components/StateCard'
import { DemoDataToggle } from '../recommendations/DemoDataToggle'
import { useLatestSimulationId } from './hooks'
import './simulations.css'
import { LoadingRegion } from '../../shared/components/LoadingRegion'

/** `/simulations` → la última simulación terminada (reemplaza la entrada del historial). */
export function SimulationsIndex() {
  const navigate = useNavigate()
  const { data: id, isPending, isError, refetch } = useLatestSimulationId()

  if (id) return <Navigate to={`/simulations/${encodeURIComponent(id)}`} replace />

  return (
    <div className="sim">
      <div className="sim__state">
        {isPending ? (
          <LoadingRegion label="la última simulación" minHeight={160}>
            <Skeleton width={360} height={160} radius={16} />
          </LoadingRegion>
        ) : isError ? (
          <StateCard kind="error" headingLevel={1} title="No pudimos cargar las simulaciones" actionLabel="Reintentar" onAction={() => void refetch()} />
        ) : (
          <StateCard kind="empty" headingLevel={1} title="Aún no hay simulaciones" actionLabel="Ir al Centro de mando" onAction={() => navigate('/dashboard')}>
            Cuando Analytics termine una simulación, aparecerá aquí.
          </StateCard>
        )}
      </div>
      <DemoDataToggle />
    </div>
  )
}
