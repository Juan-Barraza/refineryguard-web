import { useEffect, useRef, useState } from 'react'
import { Link, useLocation } from 'react-router-dom'
import { SearchIcon } from '../../shared/components/icons'
import { AssistantOrb, useAssistantOrbState } from './AssistantOrb'
import { OPENED_STATE, useAssistant } from './AssistantProvider'
import { searchWithAssistant } from './links'
import './glass-dock.css'

export interface GlassDockProps {
  /** Disparador rápido opcional del buscador Ctrl+K cuando se quiere como segunda acción del dock. */
  onOpenSearch?: () => void
}

/**
 * Dock flotante de cristal inferior: integra el orbe ocular PrevIA y evita tapar tarjetas,
 * paginación o el selector de desarrollo en 1440 / 1024 / 640 / 390 px.
 */
export function GlassDock({ onOpenSearch }: GlassDockProps) {
  const { open } = useAssistant()
  const { pathname, search } = useLocation()
  const linkRef = useRef<HTMLAnchorElement>(null)
  const openedAt = useRef<string | null>(null)
  const [interacting, setInteracting] = useState(false)
  const orbState = useAssistantOrbState(interacting)

  // Al cerrar el panel sin cambiar de pantalla, el foco vuelve al disparador del dock.
  useEffect(() => {
    if (open) {
      openedAt.current = pathname
    } else if (openedAt.current === pathname) {
      linkRef.current?.focus()
      openedAt.current = null
    } else {
      openedAt.current = null
    }
  }, [open, pathname])

  return (
    <div className={open ? 'glass-dock glass-dock--hidden' : 'glass-dock'}>
      <nav className="glass-dock__bar" aria-label="Asistente y acceso rápido">
        <Link
          ref={linkRef}
          to={{ pathname, search: searchWithAssistant(search) }}
          state={OPENED_STATE}
          className="glass-dock__trigger"
          onMouseEnter={() => setInteracting(true)}
          onMouseLeave={() => setInteracting(false)}
          onFocus={() => setInteracting(true)}
          onBlur={() => setInteracting(false)}
        >
          <AssistantOrb size={52} state={orbState} />
          <span className="glass-dock__label">Pregúntale a PrevIA</span>
        </Link>

        {onOpenSearch && (
          <>
            <span className="glass-dock__sep" aria-hidden="true" />
            <button
              type="button"
              className="glass-dock__search"
              onClick={onOpenSearch}
              aria-label="Buscar pantallas y materiales (Ctrl+K)"
              title="Buscar (Ctrl+K)"
            >
              <SearchIcon size={16} />
            </button>
          </>
        )}
      </nav>
    </div>
  )
}
