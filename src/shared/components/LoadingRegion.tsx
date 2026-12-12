import { useEffect, useState, type ReactNode } from 'react'
import { useDelayedFlag } from '../hooks/useDelayedFlag'
import { useOnlineStatus } from '../hooks/useOnlineStatus'
import './LoadingRegion.css'

interface Props {
  /** Qué se está cargando, para el lector de pantalla: «materiales», «la orden OC-4471». */
  label: string
  /** La silueta (Skeleton) que se pinta tras el anti-destello. */
  children: ReactNode
  /** Alto de la silueta: se reserva desde el primer instante para que la pantalla no salte. */
  minHeight?: number | string
  /** Clase del contenedor (la de la pantalla: `recs`, `mats`, `po`…), para conservar su relleno y ancho. */
  className?: string
  /** La consulta está en pausa por falta de red (`fetchStatus === 'paused'`). Sin red también se detecta solo. */
  paused?: boolean
}

const SLOW_AFTER_MS = 6000

/**
 * Envuelve una silueta de carga. Los primeros 150 ms reserva el espacio sin pintar nada (sin destello ni
 * salto), después muestra el skeleton, anuncia «Cargando…» una sola vez y, si la espera se alarga o no hay
 * red, lo dice con texto visible.
 */
export function LoadingRegion({ label, children, minHeight, className, paused = false }: Props) {
  const showSkeleton = useDelayedFlag(true, { delay: 150, minVisible: 0 })
  const online = useOnlineStatus()
  const [slow, setSlow] = useState(false)

  useEffect(() => {
    const timer = setTimeout(() => setSlow(true), SLOW_AFTER_MS)
    return () => clearTimeout(timer)
  }, [])

  const offline = paused || !online
  return (
    <div className={`loading-region${className ? ` ${className}` : ''}`} aria-busy="true" style={minHeight != null ? { minHeight } : undefined}>
      <span className="sr-only" role="status">Cargando {label}…</span>
      {showSkeleton && children}
      {offline ? (
        <p className="loading-region__note loading-region__note--offline">
          Sin conexión. Cargaremos esta pantalla cuando vuelva la red.
        </p>
      ) : (
        slow && <p className="loading-region__note">Está tardando más de lo normal…</p>
      )}
    </div>
  )
}
