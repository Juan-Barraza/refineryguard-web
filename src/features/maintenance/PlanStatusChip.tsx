import { PLAN_STATUS_LABEL } from '../../shared/labels'
import type { PlanStatus } from './types'

export function PlanStatusChip({ status }: { status: PlanStatus }) {
  return <span className={`plan-chip plan-chip--${status}`}>{PLAN_STATUS_LABEL[status]}</span>
}
