import type { Role } from '../../shared/types/roles'

/**
 * Solo decide qué botones se muestran; Core responde 403 si alguien fuerza la acción.
 * Según el brief, llevar la candidata a revisión es de Planeación (ADIN). El resto consulta.
 */
export function canProposePolicyReview(role: Role): boolean {
  return role === 'ADIN'
}
