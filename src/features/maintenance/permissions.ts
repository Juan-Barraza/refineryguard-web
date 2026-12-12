import type { Role } from '../../shared/types/roles'

/**
 * Solo decide qué botones se muestran; Core responde 403 si alguien fuerza la acción.
 * Según el brief, cancelar un plan es de Mantenimiento (MAINTENANCE) y Planeación (ADIN).
 */
export function canCancelPlan(role: Role): boolean {
  return role === 'MAINTENANCE' || role === 'ADIN'
}
