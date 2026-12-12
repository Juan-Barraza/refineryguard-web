import type { ReactNode } from 'react'
import { Navigate, useLocation } from 'react-router-dom'
import { canVisit, useSession } from './session'

export function RequireSession({ children }: { children: ReactNode }) {
  const { session } = useSession()
  const location = useLocation()
  // Se recuerda la ruta (con sus filtros) para retomarla tras volver a entrar.
  if (!session) return <Navigate to="/login" replace state={{ from: `${location.pathname}${location.search}` }} />
  if (!canVisit(session,location.pathname)) return <Navigate to="/dashboard" replace />
  return <>{children}</>
}
