import type { Role } from '../../shared/types/roles'

/**
 * Solo decide qué se muestra; Core responde 403 si alguien fuerza la acción.
 * Según el brief, los movimientos de bodega los registra solo Bodega (WAREHOUSE).
 */
export function canRegisterMovement(role: Role): boolean {
  return role === 'WAREHOUSE'
}
