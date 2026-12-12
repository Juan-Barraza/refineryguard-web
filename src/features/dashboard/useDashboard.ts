import { useQuery } from '@tanstack/react-query'
import { dashboard } from '../../shared/api/catalog'
import { useSession } from '../auth/session'
import { demoDashboard } from './demo'
import type { DashboardDto, DashboardResult } from './types'
import { demoLatency } from '../../shared/api/demoLatency'

/** Modo demo → datos de ejemplo marcados; modo core → GET /api/v1/dashboard. */
export function useDashboard() {
  const { session } = useSession()
  const mode = session?.mode

  return useQuery<DashboardResult>({
    queryKey: ['dashboard', mode],
    enabled: Boolean(mode),
    queryFn: async ({ signal }) => {
      if (mode === 'demo') { await demoLatency(); return { data: demoDashboard, isDemo: true } }
      return { data: await dashboard(Boolean(session?.permissions?.includes('recommendations:read')), signal), isDemo: false }
    },
  })
}
