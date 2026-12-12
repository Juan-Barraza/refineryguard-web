import type { Role } from '../../shared/types/roles'

export interface ScreenItem {
  id: string
  route: string
  name: string
  section: string
  keywords: readonly string[]
  /** Roles permitidos si la ruta tiene restricción; si se omite, acceden todos los roles con sesión. */
  allowedRoles?: readonly Role[]
}

/**
 * Catálogo de pantallas existentes en `App.tsx` / `AppLayout.tsx`.
 * Todas las rutas protegidas por `RequireSession` aceptan cualquier rol autenticado
 * (las restricciones por rol aplican sobre acciones de escritura dentro de cada vista).
 */
export const APP_SCREENS: readonly ScreenItem[] = [
  {
    id: 'screen-dashboard',
    route: '/dashboard',
    name: 'Inicio',
    section: 'Centro de mando',
    keywords: ['inicio', 'dashboard', 'centro de mando', 'kpi', 'servicio', 'riesgo', 'prioridades', 'resumen'],
  },
  {
    id: 'screen-recommendations',
    route: '/recommendations',
    name: 'Recomendaciones',
    section: 'Planeación',
    keywords: ['recomendaciones', 'comprar', 'acelerar', 'validar', 'aprobar', 'politica', 'plan', 'rec'],
  },
  {
    id: 'screen-materials',
    route: '/materials',
    name: 'Materiales',
    section: 'Catálogo',
    keywords: ['materiales', 'catalogo', 'stock', 'transito', 'posicion', 'repuestos', 'inventario', 'mat'],
  },
  {
    id: 'screen-simulations',
    route: '/simulations',
    name: 'Simulaciones',
    section: 'Planeación',
    keywords: ['simulaciones', 'laboratorio', 'escenarios', 'politica', 'p10', 'p50', 'p90', 'sim'],
  },
  {
    id: 'screen-purchase-orders',
    route: '/purchase-orders',
    name: 'Órdenes',
    section: 'Compras',
    keywords: ['ordenes', 'oc', 'compras', 'seguimiento', 'hitos', 'atrasadas', 'eta'],
  },
  {
    id: 'screen-suppliers',
    route: '/suppliers',
    name: 'Proveedores',
    section: 'Compras',
    keywords: ['proveedores', 'otif', 'plazos', 'cumplimiento', 'entregas'],
  },
  {
    id: 'screen-maintenance',
    route: '/maintenance',
    name: 'Mantenimiento',
    section: 'Operación',
    keywords: ['mantenimiento', 'planes', 'calendario', 'paradas', 'plan d', 'plan e'],
  },
  {
    id: 'screen-procurement',
    route: '/procurement',
    name: 'Abastecimiento',
    section: 'Bodega',
    keywords: ['abastecimiento', 'bodega', 'recepcion', 'consumo', 'ajuste', 'movimientos'],
  },
  {
    id: 'screen-assistant',
    route: '/dashboard?asistente=1',
    name: 'Asistente PrevIA',
    section: 'Ayuda',
    keywords: ['asistente', 'previa', 'preguntar', 'ia', 'evidencia', 'consulta'],
  },
]

const DIACRITICS_RE = /\p{Diacritic}/gu

export function normalizeSearchText(text: string): string {
  return text.normalize('NFD').replace(DIACRITICS_RE, '').toLowerCase()
}

export function filterScreens(
  screens: readonly ScreenItem[],
  rawQuery: string,
  role: Role | undefined,
): ScreenItem[] {
  if (!role) return []

  const accessible = screens.filter(
    (screen) => !screen.allowedRoles || screen.allowedRoles.includes(role),
  )

  const needle = normalizeSearchText(rawQuery.trim())
  if (!needle) return accessible

  return accessible.filter((screen) => {
    const haystack = normalizeSearchText(
      `${screen.name} ${screen.section} ${screen.route} ${screen.keywords.join(' ')}`,
    )
    return haystack.includes(needle)
  })
}
