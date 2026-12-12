import { formatQuantity } from '../../shared/formatters'
import type { PlanSummary } from './types'

/** Color del evento: sale del estado que entrega Core, nunca de comparar cifras en la interfaz. */
export type EventTone = 'ok' | 'transit' | 'risk' | 'gold' | 'muted'

export interface CalendarEvent {
  key: string
  planId: string
  date: string
  kind: 'required' | 'shortfall' | 'deadline'
  tone: EventTone
  label: string
  cancelled: boolean
}

const KIND_ORDER = { required: 0, shortfall: 1, deadline: 2 } as const

function requiredTone(plan: PlanSummary): EventTone {
  switch (plan.status) {
    case 'CANCELLED': return 'muted'
    case 'AT_RISK': return 'risk'
    case 'COVERED_BY_TRANSIT': return 'transit'
    default: return 'ok'
  }
}

/** Cada plan da la fecha requerida, el límite de compra y, si Core informa faltante, un aviso el día de la requerida. */
export function eventsOf(plan: PlanSummary): CalendarEvent[] {
  const cancelled = plan.status === 'CANCELLED'
  const events: CalendarEvent[] = [
    {
      key: `${plan.id}:required`, planId: plan.id, date: plan.requiredDate, kind: 'required', tone: requiredTone(plan), cancelled,
      label: cancelled ? `${plan.id} · Cancelado` : `${plan.id} · ${plan.title}`,
    },
    {
      key: `${plan.id}:deadline`, planId: plan.id, date: plan.purchaseDeadline, kind: 'deadline', cancelled,
      tone: cancelled ? 'muted' : plan.deadlineState === 'OVERDUE' ? 'risk' : 'gold',
      label: `Límite compra ${plan.id}`,
    },
  ]
  if (!cancelled && plan.firstShortfall) {
    const { quantity, unit, materialCode } = plan.firstShortfall
    // Nunca se suman unidades de materiales distintos: solo la primera línea y cuántas más hay.
    const more = plan.shortfallLines > 1 ? ` · +${plan.shortfallLines - 1}` : ''
    events.push({
      key: `${plan.id}:shortfall`, planId: plan.id, date: plan.requiredDate, kind: 'shortfall', tone: 'risk', cancelled,
      label: `Faltan ${formatQuantity(quantity, unit)} ${materialCode}${more}`,
    })
  }
  return events
}

/** Eventos agrupados por día y ordenados: por plan y, dentro del plan, requerida → faltante → límite. */
export function eventsByDay(plans: PlanSummary[]): Map<string, CalendarEvent[]> {
  const byDay = new Map<string, CalendarEvent[]>()
  for (const plan of plans) {
    for (const event of eventsOf(plan)) {
      const list = byDay.get(event.date)
      if (list) list.push(event)
      else byDay.set(event.date, [event])
    }
  }
  for (const list of byDay.values()) {
    list.sort((a, b) => a.planId.localeCompare(b.planId) || KIND_ORDER[a.kind] - KIND_ORDER[b.kind])
  }
  return byDay
}
