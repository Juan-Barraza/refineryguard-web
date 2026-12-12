import { useOnlineStatus } from '../hooks/useOnlineStatus'
import { WifiOffIcon } from './icons'

export const OFFLINE_TITLE = 'Necesitas conexión para esta acción'

/** Nota corta junto a un botón de escritura que está deshabilitado por falta de red. No se pinta con red. */
export function OfflineNote({ text = 'Necesitas conexión para enviarlo.' }: { text?: string }) {
  const online = useOnlineStatus()
  if (online) return null
  return (
    <p className="offline-note" role="status">
      <WifiOffIcon size={14} /> {text}
    </p>
  )
}
