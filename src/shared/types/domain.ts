/** Tipos de dominio compartidos entre módulos. Provisionales hasta contracts-v1.0.0. */
export type MaterialClass = 'A' | 'B' | 'C' | 'D' | 'E'
export type RiskLevel = 'critical' | 'high' | 'medium' | 'low'
export type ActionType = 'BUY' | 'EXPEDITE' | 'REVIEW_POLICY' | 'REVIEW_PLAN' | 'NONE'
export type RecommendationStatus =
  | 'PENDING_VALIDATION'
  | 'VALIDATED'
  | 'IN_REVIEW'
  | 'APPROVED'
  | 'REJECTED'
  | 'CLOSED'
