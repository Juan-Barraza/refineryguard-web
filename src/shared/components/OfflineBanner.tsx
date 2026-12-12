import { useEffect, useRef, useState } from 'react'
import { useIsFetching, useQueryClient } from '@tanstack/react-query'
import { formatBogotaDateTime } from '../formatters'
import { useOnlineStatus } from '../hooks/useOnlineStatus'
import { CheckIcon, WifiOffIcon } from './icons'
import './OfflineBanner.css'

const RESTORED_MS = 4000

/** Hora de la última respuesta guardada en la caché de React Query (0 si no hay ninguna). */
function useLastUpdate(): number {
  const client = useQueryClient()
  const [stamp, setStamp] = useState(0)
  useIsFetching() // se vuelve a calcular cuando cambia la actividad de red
  const latest = client.getQueryCache().getAll().reduce((max, q) => Math.max(max, q.state.dataUpdatedAt), 0)
  useEffect(() => setStamp(latest), [latest])
  return stamp || latest
}

/**
 * Aviso global de red, en el flujo (no flotante: no tapa el dock del asistente ni contenido en móvil).
 * Solo informa: no promete guardado ni dispara nada; el refresco al volver lo hace React Query.
 */
export function OfflineBanner() {
  const online = useOnlineStatus()
  const [restored, setRestored] = useState(false)
  const wasOffline = useRef(false)
  const lastUpdate = useLastUpdate()
  const frozenUpdate = useRef(0)

  if (!online && frozenUpdate.current === 0) frozenUpdate.current = lastUpdate

  useEffect(() => {
    if (!online) {
      wasOffline.current = true
      setRestored(false)
      return
    }
    if (!wasOffline.current) return
    wasOffline.current = false
    frozenUpdate.current = 0
    setRestored(true)
    const timer = setTimeout(() => setRestored(false), RESTORED_MS)
    return () => clearTimeout(timer)
  }, [online])

  const show = !online || restored
  return (
    <div className="offline-banner-slot" data-open={show ? 'true' : 'false'}>
      <div className="offline-banner-slot__inner">
        {!online && (
          <div className="offline-banner offline-banner--off" role="status" aria-live="polite">
            <WifiOffIcon size={18} />
            <p>
              <strong>Sin conexión.</strong> Estás viendo la última información cargada.
              {frozenUpdate.current > 0 && <> Última actualización: {formatBogotaDateTime(new Date(frozenUpdate.current).toISOString())}.</>}
              {' '}Para registrar o aprobar necesitas conexión.
            </p>
          </div>
        )}
        {online && restored && (
          <div className="offline-banner offline-banner--on" role="status" aria-live="polite">
            <CheckIcon size={18} />
            <p><strong>Conexión restablecida.</strong></p>
          </div>
        )}
      </div>
    </div>
  )
}
