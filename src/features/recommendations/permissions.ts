import type { Role } from '../../shared/types/roles'
import type { RecommendationActionType, RecommendationStatus } from './types'

/**
 * Qué botones se muestran. SOLO decide la presentación: Core responde 403 si alguien fuerza la acción.
 * Según el documento: valida Ingeniería (ENGINEERING) y aprueba Planeación (ADIN) tras la validación.
 */
export type ActionAvailability = 'enabled' | 'blocked' | 'hidden'

export interface RecommendationPermissions {
  validate: ActionAvailability
  approve: ActionAvailability
  reject: ActionAvailability
}

const NONE: RecommendationPermissions = { validate: 'hidden', approve: 'hidden', reject: 'hidden' }

export function recommendationPermissions(role: Role, status: RecommendationStatus): RecommendationPermissions {
  switch (role) {
    case 'ENGINEERING':
      // Ingeniería valida o rechaza lo que aún no se validó; no aprueba.
      return status === 'PENDING_VALIDATION'
        ? { validate: 'enabled', approve: 'hidden', reject: 'enabled' }
        : NONE
    case 'ADIN':
      // Planeación rechaza o aprueba; aprobar solo cuando ya fue validada. No valida.
      if (status === 'VALIDATED' || status === 'IN_REVIEW') return { validate: 'hidden', approve: 'enabled', reject: 'enabled' }
      if (status === 'PENDING_VALIDATION') return { validate: 'hidden', approve: 'blocked', reject: 'enabled' }
      return NONE
    default:
      return NONE
  }
}

export function hasActions(permissions: RecommendationPermissions): boolean {
  return permissions.validate !== 'hidden' || permissions.approve !== 'hidden' || permissions.reject !== 'hidden'
}

/** Regla del servidor simulado (modo demo): la misma matriz, aplicada como 403. */
export function isActionAllowed(role: Role, status: RecommendationStatus, action: RecommendationActionType): boolean {
  return recommendationPermissions(role, status)[action] === 'enabled'
}

/** Vista del rol: quién puede actuar, quién solo consulta y quién audita. */
export type RoleView = 'actor' | 'readonly-audit' | 'consult'

export function roleView(role: Role): RoleView {
  if (role === 'ADIN' || role === 'ENGINEERING') return 'actor'
  if (role === 'AUDITOR') return 'readonly-audit'
  return 'consult'
}
