import { formatCivilDate } from '../../shared/formatters'
import { useRowKeyboard } from '../../shared/hooks/useRowKeyboard'
import { PlanStatusChip } from './PlanStatusChip'
import type { PlanSummary } from './types'

/** Vista «Lista»: una fila por plan, con teclado (↑↓ Home End Enter). Es la alternativa completa al calendario. */
export function PlanList({ plans, selectedId, onSelect }: { plans: PlanSummary[]; selectedId: string | null; onSelect: (planId: string) => void }) {
  const keyboard = useRowKeyboard(plans, (plan) => onSelect(plan.id))

  return (
    <div className="mt-list">
      <div className="mt-list__scroll">
        <table className="mt-table" aria-label="Planes de mantenimiento">
          <thead>
            <tr>
              <th scope="col">Plan</th>
              <th scope="col">Requerida</th>
              <th scope="col">Límite de compra</th>
              <th scope="col" className="is-center">Con faltante</th>
              <th scope="col">Estado</th>
            </tr>
          </thead>
          <tbody onKeyDown={keyboard.onKeyDown}>
            {plans.map((plan, index) => (
              <tr key={plan.id} className={`mt-row${plan.id === selectedId ? ' is-selected' : ''}${plan.status === 'CANCELLED' ? ' is-cancelled' : ''}`}
                onClick={() => onSelect(plan.id)} aria-selected={plan.id === selectedId} {...keyboard.rowProps(index)}>
                <td className="mt-cell mt-cell--plan" data-label="Plan"><strong translate="no">{plan.id}</strong><span title={plan.title}>{plan.title}</span></td>
                <td className="mt-cell mt-cell--req" data-label="Requerida">{formatCivilDate(plan.requiredDate)}</td>
                <td className="mt-cell mt-cell--limit" data-label="Límite de compra">{formatCivilDate(plan.purchaseDeadline)}</td>
                <td className="mt-cell mt-cell--short is-center" data-label="Con faltante">{plan.shortfallLines > 0 && plan.status !== 'CANCELLED' ? `${plan.shortfallLines} ${plan.shortfallLines === 1 ? 'línea' : 'líneas'}` : '—'}</td>
                <td className="mt-cell mt-cell--status" data-label="Estado"><PlanStatusChip status={plan.status} /></td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  )
}
