import { apiGet, allPages } from './client'
import { bogotaCivilDate } from '../formatters'
import type { ActionType, MaterialClass, RiskLevel } from '../types/domain'
import type { Role } from '../types/roles'
import type {
  MaterialDetail,
  MaterialPage,
  MaterialQuery,
  MaterialListItem,
  PolicyPair,
} from '../../features/materials/types'
import type {
  RecommendationDetail,
  RecommendationListItem,
  RecommendationPage,
  RecommendationQuery,
  FlowStep,
} from '../../features/recommendations/types'
import type { DashboardDto, ServiceClass } from '../../features/dashboard/types'
import { ACTION_LABEL } from '../labels'

export type Material = {
  code: string
  description: string
  class: MaterialClass
  unit: string
  supplier_id: string
  policy: PolicyPair | null
  qualified_suppliers: string[]
  nominal_lead_days: number
  stock_on_hand: number
  in_transit: number
  inventory_position: number
  available_qty: number
  updated_at: string
  unit_cost_cop: number
}
export type Order = {
  id: string
  status: string
  version: number
  supplier_id: string
  issued_on: string
  promised_on: string
  revised_eta: string | null
  received_on: string | null
  items: {
    line_no: number
    material_code: string
    quantity_ordered: number
    quantity_received: number
    plan_id: string | null
  }[]
  events: { reason: string; occurred_at: string; event_type: string; revised_eta?: string }[]
}
export type Rec = {
  id: string
  material_code: string
  action: ActionType
  status: string
  priority: string
  due_on: string | null
  quantity: number | null
  budget_unit_cost_cop: number | null
  requires_technical: boolean
  proposed_policy: PolicyPair | null
  version: number
  reason_codes: string[]
  created_at: string
  approvals?: { actor: string; role: Role; decision: string; reason: string; version: number; at: string }[]
}
type Detail = Material & {
  history: { month: string; consumption: number; demand: number }[]
  open_orders: Order[]
  forecast: { monthly_mean: number | null; method: string } | null
  analysis?: { risk?: { p: number | null; lead_p90: number; lead_n: number } }
}
export const today = () => bogotaCivilDate(new Date().toISOString())
export const stamp = () => ({ asOf: new Date().toISOString(), freshness: 'fresh' as const })
export const catalog = (signal?: AbortSignal) => allPages<Material>('/materials', signal)
export const rawMaterial = (code: string, signal?: AbortSignal) =>
  apiGet<Detail>('/materials/' + encodeURIComponent(code), signal)
export const recommendations = (read: boolean, signal?: AbortSignal) =>
  read ? allPages<Rec>('/recommendations', signal) : Promise.resolve([] as Rec[])
export const openOrders = (signal?: AbortSignal) =>
  allPages<Order>('/purchase-orders?status=OPEN&status=PARTIALLY_RECEIVED', signal)
// Core almacena seis decimales. Evita residuos binarios al distribuir una recepción.
export const roundQty = (value: number) => Math.round(value * 1e6) / 1e6
export const pending = (o: Order) => roundQty(o.items.reduce((n, i) => n + i.quantity_ordered - i.quantity_received, 0))
export const eta = (o: Order) => o.revised_eta ?? o.promised_on
export const days = (from: string, to: string) => Math.round((Date.parse(to) - Date.parse(from)) / 86400000)
export function paginate<T>(items: T[], page: number, pageSize: number) {
  return { items: items.slice((page - 1) * pageSize, page * pageSize), total: items.length, page, pageSize, ...stamp() }
}
const priorities: Record<string, RiskLevel> = { CRITICAL: 'critical', HIGH: 'high', NORMAL: 'medium', LOW: 'low' }
const levels = ['critical', 'high', 'medium', 'low']
function active(rows: Rec[]) {
  const latest = new Map<string, Rec>()
  for (const row of rows) {
    const prev = latest.get(row.material_code)
    if (!prev || prev.created_at < row.created_at) latest.set(row.material_code, row)
  }
  for (const [code, row] of latest) if (['STALE', 'EXECUTED', 'REJECTED'].includes(row.status)) latest.delete(code)
  return latest
}
function item(m: Material, rec?: Rec): MaterialListItem {
  const position = m.inventory_position
  const risk = rec
    ? priorities[rec.priority]
    : m.available_qty === 0 && position === 0
      ? 'critical'
      : m.available_qty === 0
        ? 'high'
        : m.policy?.pp != null && position <= m.policy.pp
          ? 'medium'
          : 'low'
  return {
    code: m.code,
    description: m.description,
    materialClass: m.class,
    unit: m.unit,
    stockOnHand: m.stock_on_hand,
    inTransit: m.in_transit,
    position,
    risk,
    policy: m.policy?.pp != null ? m.policy : null,
    suggestion: rec ? { action: rec.action, quantity: rec.quantity, planRef: null } : null,
  }
}
function matches(code: string, description: string, q?: string) {
  return !q || (code + ' ' + description).toLowerCase().includes(q.toLowerCase())
}
export async function materials(q: MaterialQuery, read: boolean, signal?: AbortSignal): Promise<MaterialPage> {
  const [rows, recs] = await Promise.all([catalog(signal), recommendations(read, signal)])
  const byCode = active(recs)
  const list = rows
    .filter((m) => (!q.materialClass || m.class === q.materialClass) && matches(m.code, m.description, q.q))
    .map((m) => item(m, byCode.get(m.code)))
  list.sort((a, b) =>
    q.sort === 'risk'
      ? levels.indexOf(a.risk) - levels.indexOf(b.risk)
      : q.sort === 'stock'
        ? a.stockOnHand - b.stockOnHand
        : q.sort === 'suggestion'
          ? (b.suggestion?.quantity ?? 0) - (a.suggestion?.quantity ?? 0)
          : a.code.localeCompare(b.code),
  )
  // Prioriza los pendientes al abrir Recepción, conservando el catálogo completo para búsquedas.
  if (q.preferInTransit) list.sort((a, b) => Number(b.inTransit > 0) - Number(a.inTransit > 0))
  return { ...paginate(list, q.page, q.pageSize), catalogTotal: rows.length }
}
export async function material(code: string, read: boolean, signal?: AbortSignal): Promise<MaterialDetail> {
  const [m, recs] = await Promise.all([rawMaterial(code, signal), recommendations(read, signal)])
  const rec = active(recs).get(code)
  const first = m.open_orders[0]
  return {
    ...item(m, rec),
    stockoutSince: null,
    inTransitRef: first?.id ?? null,
    eta: first ? eta(first) : null,
    activeRecommendation: rec ? { id: rec.id, action: rec.action } : null,
    policy: m.policy?.pp != null ? { reference: m.policy, proposed: rec?.proposed_policy ?? null } : null,
    demand: m.history.map((x) => ({ period: x.month, consumption: x.consumption, demand: x.demand })),
    forecast: null,
    forecastFrom: null,
    leadTime: null,
    indicators: { forecast: m.forecast, risk: m.analysis?.risk?.p ?? null },
    openOrders: m.open_orders.map((o) => ({
      id: o.id,
      kind: 'PO',
      quantity: pending(o),
      unit: m.unit,
      promisedDate: o.promised_on,
      issuedDate: o.issued_on,
      eta: eta(o),
      status: eta(o) < today() ? 'LATE' : 'ON_TIME',
    })),
  }
}
function row(r: Rec, m: Material): RecommendationListItem {
  const status =
    r.status === 'PROPOSED'
      ? r.requires_technical
        ? 'PENDING_VALIDATION'
        : 'IN_REVIEW'
      : r.status === 'TECH_VALIDATED'
        ? 'VALIDATED'
        : r.status === 'REJECTED'
          ? 'REJECTED'
          : ['EXECUTED', 'STALE'].includes(r.status)
            ? 'CLOSED'
            : 'APPROVED'
  return {
    id: r.id,
    materialCode: r.material_code,
    description: m.description,
    materialClass: m.class,
    action: r.action,
    quantity: r.quantity,
    unit: m.unit,
    dueDate: r.due_on,
    risk: priorities[r.priority],
    owner: null,
    status,
    coreStatus: r.status,
  }
}
export async function recPage(q: RecommendationQuery, signal?: AbortSignal): Promise<RecommendationPage> {
  const [rows, ms] = await Promise.all([recommendations(true, signal), catalog(signal)])
  const byAction = { BUY: 0, EXPEDITE: 0, REVIEW_PLAN: 0, REVIEW_POLICY: 0, NONE: 0 }
  const items = rows
    .map((r) => row(r, ms.find((m) => m.code === r.material_code)!))
    .filter(
      (i) =>
        (!q.materialClass || i.materialClass === q.materialClass) &&
        (!q.risk?.length || q.risk.includes(i.risk)) &&
        matches(i.materialCode, i.description, q.q),
    )
  for (const i of items) byAction[i.action]++
  return {
    ...paginate(
      items.filter((i) => !q.action || i.action === q.action),
      q.page,
      q.pageSize,
    ),
    summary: { byAction },
  }
}
export async function recommendation(id: string, signal?: AbortSignal): Promise<RecommendationDetail> {
  const rec = await apiGet<Rec>('/recommendations/' + encodeURIComponent(id), signal)
  const m = await rawMaterial(rec.material_code, signal)
  const approvals = rec.approvals ?? []
  const last = approvals[approvals.length - 1]
  const steps: Role[] = [...(rec.requires_technical ? ['ENGINEERING' as const] : []), 'ADIN']
  if (rec.action === 'BUY' && rec.quantity) steps.push('MANAGER')
  const flow = steps.map((role, i): FlowStep => {
    const a = approvals.find((a) => a.role === role)
    return {
      key: role,
      label: role === 'ENGINEERING' ? 'Validación técnica' : role === 'ADIN' ? 'Aprobación ADIN' : 'Presupuesto',
      actorRole: role,
      actor: a?.actor ?? role,
      note: a?.reason,
      at: a?.at,
      state: a
        ? a.decision === 'REJECTED'
          ? 'rejected'
          : 'done'
        : ['STALE', 'REJECTED'].includes(rec.status)
          ? 'skipped'
          : i === approvals.length
            ? 'current'
            : 'waiting',
    }
  })
  const first = m.open_orders[0]
  return {
    ...row(rec, m),
    version: rec.version,
    title: ACTION_LABEL[rec.action] + ' · ' + m.code,
    targetDate: rec.due_on,
    reason: rec.reason_codes.join(' · '),
    projection: null,
    flow,
    core: rec,
    material: m,
    evidence: {
      stockOnHand: m.stock_on_hand,
      inTransit: m.in_transit,
      inTransitRef: first?.id ?? null,
      position: m.inventory_position,
      policy: m.policy,
      avgMonthlyConsumption: m.history.length
        ? m.history.reduce((n, x) => n + x.consumption, 0) / m.history.length
        : null,
      supplierEta: first ? eta(first) : null,
    },
    audit: approvals.map((a) => ({
      actor: a.actor,
      at: a.at,
      text: a.decision + ' · ' + a.reason,
      version: a.version,
    })),
    decision: last
      ? {
          by: last.actor,
          byRole: last.role,
          kind: last.decision === 'REJECTED' ? 'rejected' : last.role === 'ENGINEERING' ? 'validated' : 'approved',
          at: last.at,
          reason: last.reason,
          followUp: null,
        }
      : null,
  }
}
type Dashboard = {
  as_of: string
  updated_at: string
  capital_cop: number
  critical_shortages_material_months: number
  on_time: number
  closed: number
  open_purchase_orders: number
  committed_cop: number
  plans_at_risk: number
  active_plans: number
  service: number | null
  service_by_class: { class: MaterialClass; shortages: number; service: number | null }[]
}
export async function dashboard(read: boolean, signal?: AbortSignal): Promise<DashboardDto> {
  const [d, ms, recs] = await Promise.all([
    apiGet<Dashboard>('/dashboard', signal),
    catalog(signal),
    recommendations(read, signal),
  ])
  const current = active(recs)
  const list = ms.map((m) => item(m, current.get(m.code)))
  const cls = (c: ServiceClass) => d.service_by_class.find((s) => s.class === c)
  const riskByClass = (['A', 'B', 'C'] as const).map((materialClass) => {
    const values = list.filter((i) => i.materialClass === materialClass)
    const count = (risk: RiskLevel) => values.filter((i) => i.risk === risk).length
    return {
      materialClass,
      total: values.length,
      critical: count('critical'),
      high: count('high'),
      medium: count('medium'),
      low: count('low'),
    }
  })
  const asOf = d.as_of + 'T00:00:00-05:00'
  return {
    asOf,
    freshness: d.as_of < today() ? 'stale' : 'fresh',
    materialCount: ms.length,
    capital: { cop: d.capital_cop, changeFraction: null, comparedToPeriod: null },
    criticalShortfalls: {
      count: d.critical_shortages_material_months,
      byClass: { A: cls('A')?.shortages, B: cls('B')?.shortages },
    },
    ordersOnTime: {
      rate: d.closed ? d.on_time / d.closed : null,
      onTime: d.on_time,
      closed: d.closed,
      period: d.as_of.slice(0, 7),
    },
    openPurchases: { count: d.open_purchase_orders, committedCop: d.committed_cop },
    maintenancePlansAtRisk: { atRisk: d.plans_at_risk, total: d.active_plans, deadlineWithinDays: 0 },
    criticalRecommendations: {
      count: recs.filter((r) => r.priority === 'CRITICAL' && ['PROPOSED', 'TECH_VALIDATED'].includes(r.status)).length,
      analyzedAt:
        recs
          .map((r) => r.created_at)
          .sort()
          .pop() ?? '',
    },
    service: {
      average: d.service,
      byClass: { A: cls('A')?.service ?? null, B: cls('B')?.service ?? null, C: cls('C')?.service ?? null },
      noDemand: null,
    },
    riskByClass,
    priorities: list
      .filter((i) => i.suggestion && i.suggestion.action !== 'NONE')
      .sort((a, b) => levels.indexOf(a.risk) - levels.indexOf(b.risk))
      .map((i) => ({
        code: i.code,
        description: i.description,
        action: i.suggestion!.action,
        risk: i.risk,
        dueDate: current.get(i.code)!.due_on,
      })),
  }
}
