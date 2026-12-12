import type { ReactNode } from 'react'
import { SearchIcon } from './icons'
import './StateCard.css'

/** `empty` = vacío real (∅); `filtered` = hay datos pero los filtros no dejan ninguno (lupa). */
export type StateKind = '401' | '403' | '404' | '409' | '422' | '503' | 'error' | 'empty' | 'filtered'

const DEFAULTS: Record<StateKind, { badge: ReactNode; tone: string; title: string; text: string }> = {
  '401': {
    badge: '401',
    tone: 'info',
    title: 'Tu sesión expiró',
    text: 'Vuelve a entrar con SSO. Guardamos los filtros en la URL para retomar donde ibas.',
  },
  '403': {
    badge: '403',
    tone: 'danger',
    title: 'Sin acceso',
    text: 'Tu rol no incluye esta vista. Si crees que es un error, consulta con el administrador.',
  },
  '404': {
    badge: '404',
    tone: 'neutral',
    title: 'No encontramos este registro',
    text: 'Puede que ya no exista o que el enlace esté incompleto.',
  },
  '409': {
    badge: '409',
    tone: 'warn',
    title: 'Esta recomendación cambió',
    text: 'Otra persona la actualizó mientras la revisabas. Recarga para ver la versión vigente.',
  },
  '422': {
    badge: '422',
    tone: 'gold',
    title: 'Revisa los datos',
    text: 'Hay campos que no cumplen lo esperado.',
  },
  '503': {
    badge: '503',
    tone: 'warn',
    title: 'Servicio no disponible',
    text: 'Los datos de Core siguen disponibles. Inténtalo de nuevo en unos minutos.',
  },
  error: {
    badge: '!',
    tone: 'warn',
    title: 'No pudimos cargar esta pantalla',
    text: 'Revisa tu conexión e inténtalo de nuevo.',
  },
  empty: {
    badge: '∅',
    tone: 'neutral',
    title: 'Sin resultados',
    text: 'Prueba otra búsqueda o limpia los filtros.',
  },
  filtered: {
    badge: <SearchIcon size={26} />,
    tone: 'neutral',
    title: 'Sin coincidencias',
    text: 'Ningún resultado con estos filtros.',
  },
}

interface Props {
  kind: StateKind
  title?: string
  children?: ReactNode
  /** Botón de salida: toda situación de error tiene una. */
  actionLabel?: string
  onAction?: () => void
  /** El botón principal usa el estilo primario cuando la salida es la acción natural (p. ej. «Limpiar filtros»). */
  primary?: boolean
  /** Segunda salida, con estilo de enlace, a la derecha de la principal. */
  secondaryLabel?: string
  onSecondary?: () => void
  /** Código del registro o la ruta pedida, en mono. */
  code?: string
  /** Si es true se anuncia como alerta a lectores de pantalla. */
  alert?: boolean
  /** 1 cuando la tarjeta es todo el contenido de la ruta (así la ruta conserva un solo h1). */
  headingLevel?: 1 | 2
}

export function StateCard({
  kind,
  title,
  children,
  actionLabel,
  onAction,
  primary = false,
  secondaryLabel,
  onSecondary,
  code,
  alert = true,
  headingLevel = 2,
}: Props) {
  const preset = DEFAULTS[kind]
  const Heading = headingLevel === 1 ? 'h1' : 'h2'
  const quiet = kind === 'empty' || kind === 'filtered'
  const hasPrimary = Boolean(actionLabel && onAction)
  const hasSecondary = Boolean(secondaryLabel && onSecondary)
  return (
    <section className={`card state-card state-card--${preset.tone}`} role={alert && !quiet ? 'alert' : 'status'}>
      <span className="state-card__badge" aria-hidden="true">{preset.badge}</span>
      <Heading className="state-card__title">{title ?? preset.title}</Heading>
      {code && <span className="meta-chip state-card__code" translate="no" title={code}>{code}</span>}
      <p className="state-card__text">{children ?? preset.text}</p>
      {(hasPrimary || hasSecondary) && (
        <div className="state-card__actions">
          {hasPrimary && (
            <button type="button" className={primary ? 'btn-primary' : 'btn-secondary'} onClick={onAction}>
              {actionLabel}
            </button>
          )}
          {hasSecondary && (
            <button type="button" className="state-card__link" onClick={onSecondary}>
              {secondaryLabel}
            </button>
          )}
        </div>
      )}
    </section>
  )
}

/** Estado de la interfaz que corresponde a un código HTTP (0 = sin conexión). */
export function stateKindForStatus(status: number | null | undefined): StateKind {
  switch (status) {
    case 401: case 403: case 404: case 409: case 422: case 503:
      return String(status) as StateKind
    default:
      return 'error'
  }
}
