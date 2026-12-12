import type { DashboardDto } from './types'

/**
 * DATOS DE DEMOSTRACIÓN. Ilustrativos, no provienen de Core.
 * Solo se usan en modo demo y la interfaz los marca como tales.
 * Eliminar este archivo cuando el modo demo ya no haga falta.
 */
export const demoDashboard: DashboardDto = {
  asOf: '2026-12-11T06:00:00-05:00',
  freshness: 'fresh',
  materialCount: 100,
  capital: { cop: 48_230_000_000, changeFraction: -0.032, comparedToPeriod: '2026-10' },
  criticalShortfalls: { count: 7, byClass: { B: 4, A: 3 } },
  ordersOnTime: { rate: 0.82, onTime: 18, closed: 22, period: '2026-11' },
  openPurchases: { count: 34, committedCop: 6_120_000_000 },
  maintenancePlansAtRisk: { atRisk: 5, total: 23, deadlineWithinDays: 15 },
  criticalRecommendations: { count: 12, analyzedAt: '2026-12-11T06:00:00-05:00' },
  service: {
    average: 0.91,
    byClass: { A: 0.94, B: 0.86, C: 0.97 },
    noDemand: null,
  },
  riskByClass: [
    { materialClass: 'B', total: 22, critical: 3, high: 5, medium: 8, low: 6 },
    { materialClass: 'A', total: 26, critical: 2, high: 4, medium: 9, low: 11 },
    { materialClass: 'C', total: 52, critical: 0, high: 1, medium: 6, low: 45 },
  ],
  priorities: [
    { code: 'MAT-021', description: 'Sello mecánico bomba P-101', action: 'EXPEDITE', risk: 'critical', dueDate: '2026-12-11' },
    { code: 'MAT-047', description: 'Rodamiento SKF 6316', action: 'BUY', risk: 'critical', dueDate: '2026-12-13' },
    { code: 'MAT-112', description: 'Válvula de control 4"', action: 'REVIEW_PLAN', risk: 'high', dueDate: '2026-12-15' },
    { code: 'MAT-078', description: 'Transmisor de presión', action: 'REVIEW_POLICY', risk: 'medium', dueDate: '2026-12-18' },
    { code: 'MAT-005', description: 'Empaquetadura espiral 6"', action: 'NONE', risk: 'low', dueDate: null },
  ],
}
