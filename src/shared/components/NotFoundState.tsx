import { useLocation, useNavigate } from 'react-router-dom'
import { OPEN_COMMAND_SEARCH_EVENT } from '../../features/command-search/useCommandSearch'
import { StateCard } from './StateCard'

const KNOWN_CODE = /(?:MAT|REC|OC|SIM|OT|D)-\d+/i

/** Ruta inexistente. Se pinta dentro del layout, con el código o la ruta pedida y dos salidas. */
export function NotFoundState() {
  const { pathname } = useLocation()
  const navigate = useNavigate()
  const requested = KNOWN_CODE.exec(pathname)?.[0]?.toUpperCase() ?? pathname
  const code = requested.length > 48 ? `${requested.slice(0, 47)}…` : requested
  return (
    <div className="page-shell page-shell--state">
      <div className="page-shell__state">
        <StateCard
          kind="404"
          headingLevel={1}
          title="Esta página no existe"
          code={code}
          primary
          actionLabel="Ir al Centro de mando"
          onAction={() => navigate('/dashboard')}
          secondaryLabel="Buscar material"
          onSecondary={() => window.dispatchEvent(new Event(OPEN_COMMAND_SEARCH_EVENT))}
        >
          Puede que el enlace esté incompleto o que la página haya cambiado de lugar.
        </StateCard>
      </div>
    </div>
  )
}
