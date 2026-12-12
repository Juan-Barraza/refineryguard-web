import type { Role } from '../../shared/types/roles'

/**
 * Solo decide qué botones se muestran; Core responde 403 si alguien fuerza la acción.
 * Según el brief, las acciones sobre la orden son de Compras (PROCUREMENT) y Planeación (ADIN).
 */
export function canActOnOrder(role: Role): boolean {
  return role === 'PROCUREMENT' || role === 'ADIN'
}
