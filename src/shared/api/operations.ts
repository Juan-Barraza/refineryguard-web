import { allPages, apiGet, apiPost, keyHeader, type Page } from './client'
import { catalog, days, eta, openOrders, paginate, pending, rawMaterial, roundQty, stamp, today, type Order } from './catalog'
import { ApiError } from '../errors/ApiError'
import type {
  BoardColumn,
  PurchaseOrderBoard,
  PurchaseOrderDetail,
  PurchaseOrderStatus,
} from '../../features/purchase-orders/types'
import type { PlanCalendar, PlanDetail, CancellationImpact } from '../../features/maintenance/types'
import type { Movement, MovementDraft, MovementPage, MovementPreview } from '../../features/procurement/types'
import type { SupplierCard, SupplierPage } from '../../features/suppliers/types'

type Plan = {
  id: string
  planned_on: string
  needed_on: string
  version: number
  status: string
  items: { material_code: string; quantity: number; reserved_qty: number }[]
}
export type Reservation = { id: string; material_code: string; quantity: number; status: string; plan_version: number }
type Supplier = { id: string; name: string; status: string; lead_time_p50_days: number | null }
const average = (values: number[]) => (values.length ? values.reduce((a, b) => a + b, 0) / values.length : null)
function state(o: Order): PurchaseOrderStatus {
  if (o.status === 'RECEIVED') return 'RECEIVED'
  if (o.status === 'CANCELLED') return 'CANCELLED'
  if (o.status === 'PARTIALLY_RECEIVED') return 'PARTIAL'
  if (eta(o) < today()) return 'LATE'
  if (eta(o) === today()) return 'DUE_TODAY'
  return eta(o) > o.promised_on ? 'AT_RISK' : 'ON_TIME'
}
export async function board(signal?: AbortSignal): Promise<PurchaseOrderBoard> {
  const [orders, ms, ss] = await Promise.all([
    openOrders(signal),
    catalog(signal),
    allPages<Supplier>('/suppliers', signal),
  ])
  const stages: BoardColumn['stage'][] = ['ISSUED', 'MANUFACTURING', 'IN_TRANSIT', 'TO_RECEIVE']
  const columns = stages.map((stage): BoardColumn => ({ stage, total: 0, items: [] }))
  for (const o of orders) {
    const col = columns[o.status === 'PARTIALLY_RECEIVED' || eta(o) <= today() ? 3 : 0]
    for (const i of o.items) {
      const quantity = i.quantity_ordered - i.quantity_received
      if (quantity <= 0) continue
      col.items.push({
        id: o.id,
        status: state(o),
        supplierId: o.supplier_id,
        supplierName: ss.find((s) => s.id === o.supplier_id)?.name ?? o.supplier_id,
        materialCode: i.material_code,
        quantity,
        unit: ms.find((m) => m.code === i.material_code)?.unit ?? '',
        note: 'Entrega · ' + eta(o),
      })
      col.total++
    }
  }
  return { columns, ...stamp() }
}
export async function order(id: string, signal?: AbortSignal): Promise<PurchaseOrderDetail> {
  const rows = await allPages<Order>('/purchase-orders', signal)
  const o = rows.find((o) => o.id === id)
  if (!o?.items.length) throw new ApiError(404)
  const line = o.items[0]
  const [m, ss] = await Promise.all([
    rawMaterial(line.material_code, signal),
    allPages<Supplier>('/suppliers?q=' + encodeURIComponent(o.supplier_id), signal),
  ])
  const delay = days(o.promised_on, o.received_on ?? today())
  return {
    id,
    core: o,
    supplierName: ss.find((s) => s.id === o.supplier_id)?.name ?? o.supplier_id,
    materialCode: m.code,
    quantity: line.quantity_ordered,
    unit: m.unit,
    owner: 'Compras',
    status: state(o),
    delayDays: Math.max(0, delay),
    delayCause: o.events.filter((e) => e.event_type === 'DELAY_REPORTED').pop()?.reason ?? null,
    promisedDate: o.promised_on,
    revisedEta: o.revised_eta,
    coverage: null,
    alternativeRequest: null,
    milestones: [
      { key: 'issue', label: 'Emisión', state: 'DONE', date: o.issued_on, dateKind: 'ACTUAL' },
      ...o.events.map((e, i) => ({
        key: String(i),
        label: e.reason,
        state: 'DONE' as const,
        date: e.occurred_at.slice(0, 10),
        dateKind: 'ACTUAL' as const,
      })),
      {
        key: 'delivery',
        label: 'Recepción',
        state: o.received_on ? 'DONE' : eta(o) < today() ? 'OVERDUE' : 'PENDING',
        date: o.received_on ?? eta(o),
        dateKind: o.received_on ? 'ACTUAL' : 'ETA',
      },
    ],
  }
}
export async function suppliers(page: number, size: number, signal?: AbortSignal): Promise<SupplierPage> {
  const [ss, ms, os, dashboard] = await Promise.all([
    allPages<Supplier>('/suppliers', signal),
    catalog(signal),
    allPages<Order>('/purchase-orders', signal),
    apiGet<{ as_of: string }>('/dashboard', signal),
  ])
  const months = Array.from({ length: 6 }, (_, n) => {
    const month = new Date(dashboard.as_of)
    month.setUTCMonth(month.getUTCMonth() + n - 5, 1)
    return month.toISOString().slice(0, 7)
  })
  const cards = ss.map((s): SupplierCard => {
    const rows = os.filter((o) => o.supplier_id === s.id)
    const closed = rows.filter(
      (o) =>
        o.status === 'RECEIVED' &&
        o.received_on &&
        o.promised_on &&
        o.received_on <= dashboard.as_of &&
        months.includes(o.received_on.slice(0, 7)),
    )
    const open = rows.filter((o) => ['OPEN', 'PARTIALLY_RECEIVED'].includes(o.status))
    const rate = (items: Order[]) =>
      average(
        items.map((o) =>
          Number(o.received_on! <= o.promised_on && o.items.every((i) => i.quantity_received >= i.quantity_ordered)),
        ),
      )
    const otif = rate(closed)
    const otifTrend = months.map((period) => ({
      period,
      otif: rate(closed.filter((o) => o.received_on!.startsWith(period))),
    }))
    const materials = ms.filter((m) => m.supplier_id === s.id || m.qualified_suppliers.includes(s.id))
    return {
      id: s.id,
      name: s.name,
      city: '',
      homologated: materials.some((m) => m.qualified_suppliers.includes(s.id)),
      risk: open.some((o) => eta(o) < today()) ? 'high' : otif !== null && otif < 0.9 ? 'medium' : 'low',
      otif,
      otifTrend,
      promisedLeadDays: average(closed.map((o) => days(o.issued_on, o.promised_on))),
      actualLeadDays: average(closed.map((o) => days(o.issued_on, o.received_on!))),
      openOrders: open.length,
      materialCodes: materials.map((m) => m.code),
    }
  })
  return {
    ...paginate(cards, page, size),
    summary: {
      activeCount: ss.filter((s) => s.status === 'APPROVED').length,
      total: ss.length,
      otifAvg: average(cards.flatMap((c) => (c.otif == null ? [] : [c.otif]))),
      leadTimeGapDays: average(
        cards.flatMap((c) =>
          c.actualLeadDays == null || c.promisedLeadDays == null ? [] : [c.actualLeadDays - c.promisedLeadDays],
        ),
      ),
      withAlternative: ss.filter((s) =>
        ms.some((m) => m.supplier_id === s.id && m.qualified_suppliers.some((id) => id !== s.id)),
      ).length,
    },
  }
}

async function plans(signal?: AbortSignal) {
  const [rows, ms, orders] = await Promise.all([allPages<Plan>('/plans', signal), catalog(signal), openOrders(signal)])
  return rows.map((p): PlanDetail => {
    const lines = p.items.map((i) => {
      const m = ms.find((m) => m.code === i.material_code)!
      const linked = orders.flatMap((o) =>
        o.items
          .filter((l) => l.plan_id === p.id && l.material_code === m.code)
          .map((l) => ({ eta: eta(o), qty: l.quantity_ordered - l.quantity_received })),
      )
      const inTransit = linked.reduce((n, l) => n + l.qty, 0)
      const timely = linked.reduce((n, l) => n + (l.eta <= p.needed_on ? l.qty : 0), 0)
      return {
        materialCode: m.code,
        description: m.description,
        unit: m.unit,
        planned: i.quantity,
        reserved: i.reserved_qty,
        inTransit,
        transitLate: timely < inTransit,
        transitEta: linked.map((l) => l.eta).sort()[0] ?? null,
        shortfall: p.status === 'ACTIVE' ? Math.max(0, i.quantity - i.reserved_qty - timely) : 0,
        lead: m.nominal_lead_days,
        timely,
      }
    })
    const first = lines.find((l) => l.shortfall > 0)
    const deadline = new Date(p.needed_on)
    deadline.setUTCDate(deadline.getUTCDate() - Math.max(0, ...lines.map((l) => l.lead)))
    const purchaseDeadline = deadline.toISOString().slice(0, 10)
    return {
      id: p.id,
      version: p.version,
      rawStatus: p.status,
      title: lines.map((l) => l.description).join(', ') || p.id,
      kind: ms.find((m) => m.code === lines[0]?.materialCode)?.class === 'E' ? 'E' : 'D',
      requiredDate: p.needed_on,
      purchaseDeadline,
      deadlineState: !first ? 'MET' : purchaseDeadline < today() ? 'OVERDUE' : 'UPCOMING',
      status:
        p.status === 'EXECUTED'
          ? 'EXECUTED'
          : p.status === 'CANCELLED'
            ? 'CANCELLED'
            : first
              ? 'AT_RISK'
              : lines.some((l) => l.timely)
                ? 'COVERED_BY_TRANSIT'
                : 'COVERED',
      firstShortfall: first ? { materialCode: first.materialCode, quantity: first.shortfall, unit: first.unit } : null,
      shortfallLines: lines.filter((l) => l.shortfall).length,
      lines,
    }
  })
}
export async function calendar(from: string, to: string, signal?: AbortSignal): Promise<PlanCalendar> {
  const rows = (await plans(signal)).filter((p) => p.requiredDate >= from && p.requiredDate <= to)
  const lines = rows.filter((p) => p.rawStatus === 'ACTIVE').flatMap((p) => p.lines)
  return {
    ...stamp(),
    plans: rows,
    kpis: lines.reduce(
      (a, l) => ({
        planned: a.planned + 1,
        reserved: a.reserved + Number(l.reserved > 0),
        transitOnTime: a.transitOnTime + Number((l.timely ?? 0) > 0),
        shortfall: a.shortfall + Number(l.shortfall > 0),
      }),
      { planned: 0, reserved: 0, transitOnTime: 0, shortfall: 0 },
    ),
  }
}
export async function plan(id: string, signal?: AbortSignal) {
  const row = (await plans(signal)).find((p) => p.id === id)
  if (!row) throw new ApiError(404)
  return row
}
export const reservations = (id: string, signal?: AbortSignal) =>
  allPages<Reservation>('/plans/' + encodeURIComponent(id) + '/reservations?status=ACTIVE', signal)
export async function impact(id: string, signal?: AbortSignal): Promise<CancellationImpact> {
  const [os, ms, rs] = await Promise.all([openOrders(signal), catalog(signal), reservations(id, signal)])
  return {
    linkedOrders: os.flatMap((o) =>
      o.items
        .filter((i) => i.plan_id === id)
        .map((i) => ({
          id: o.id,
          supplierName: o.supplier_id,
          quantity: i.quantity_ordered - i.quantity_received,
          unit: ms.find((m) => m.code === i.material_code)?.unit ?? '',
        })),
    ),
    releasedReservations: rs.map((r) => ({ materialCode: r.material_code })),
    affectedRecommendations: [],
  }
}
type RawMovement = {
  id: string
  occurred_at: string
  movement_type: Movement['type']
  material_code: string
  description: string
  unit: string
  quantity: number
  balance_after: number
  purchase_order_id: string | null
  reason: string
  recorded_by: string
  actor_id: string
  adjustment_direction: string
}
function movement(m: RawMovement): Movement {
  return {
    id: m.id,
    at: m.occurred_at,
    type: m.movement_type,
    materialCode: m.material_code,
    description: m.description,
    quantity: m.movement_type === 'CONSUMPTION' || m.adjustment_direction === 'DECREASE' ? -m.quantity : m.quantity,
    unit: m.unit,
    balanceAfter: m.balance_after,
    document: {
      kind: m.purchase_order_id ? 'PO' : m.movement_type === 'CONSUMPTION' ? 'WORK_ORDER' : 'ADJUSTMENT',
      ref: m.purchase_order_id ?? m.reason,
      partial: false,
    },
    recordedBy: m.recorded_by ?? m.actor_id,
  }
}
export async function movements(page: number, pageSize: number, signal?: AbortSignal): Promise<MovementPage> {
  const res = await apiGet<Page<RawMovement>>('/inventory/movements?page=' + page + '&page_size=' + pageSize, signal)
  return { ...stamp(), page, pageSize, total: res.total, items: res.items.map(movement) }
}
export async function preview(d: MovementDraft, signal?: AbortSignal): Promise<MovementPreview> {
  const m = await rawMaterial(d.materialCode, signal)
  const diff = (d.type === 'CONSUMPTION' || d.direction === 'OUT' ? -1 : 1) * d.quantity
  const o = m.open_orders.find((o) => o.id === d.purchaseOrderId)
  const left = o ? pending(o) : 0
  const receipt = d.type === 'RECEIPT'
  const onHand = m.stock_on_hand + diff,
    inTransit = m.in_transit - (receipt ? d.quantity : 0)
  const problem =
    receipt && d.quantity > left
      ? 'Supera el pendiente de la orden'
      : m.available_qty + diff < 0
        ? 'Saldo disponible insuficiente'
        : ''
  return {
    unit: m.unit,
    location: null,
    before: { onHand: m.stock_on_hand, inTransit: m.in_transit, position: m.inventory_position },
    after: { onHand, inTransit, position: onHand + inTransit },
    closes: { purchaseOrderId: null, recommendation: null },
    warnings: problem ? [{ message: problem, blocking: true }] : [],
  }
}
export async function register(d: MovementDraft, key: string, at: string): Promise<Movement> {
  const m = await rawMaterial(d.materialCode)
  const reason = [d.workOrder, d.note].filter(Boolean).join(' · ') || d.type + ' ' + d.materialCode
  let result: RawMovement
  if (d.type === 'RECEIPT') {
    const o = m.open_orders.find((o) => o.id === d.purchaseOrderId)
    if (!o) throw new ApiError(409, 'Orden sin saldo pendiente')
    let qty = d.quantity
    const line_receipts = o.items.flatMap((i) => {
      const quantity_received = Math.min(qty, roundQty(i.quantity_ordered - i.quantity_received))
      qty = roundQty(qty - quantity_received)
      return quantity_received ? [{ line_no: i.line_no, quantity_received }] : []
    })
    if (qty > 0) throw new ApiError(409, 'Cantidad superior al pendiente')
    const event = await apiPost<{ balances: RawMovement[] }>(
      '/purchase-orders/' + encodeURIComponent(o.id) + '/events',
      { event_type: 'RECEIPT_RECORDED', occurred_at: at, expected_version: o.version, reason, line_receipts },
      undefined,
      keyHeader(key),
    )
    result = { ...event.balances[event.balances.length - 1], quantity: d.quantity }
  } else {
    result = await apiPost<RawMovement>(
      '/inventory/movements',
      {
        material_code: m.code,
        movement_type: d.type,
        quantity: d.quantity,
        reason,
        occurred_at: at,
        adjustment_direction: d.type === 'ADJUSTMENT' ? (d.direction === 'IN' ? 'INCREASE' : 'DECREASE') : undefined,
      },
      undefined,
      keyHeader(key),
    )
  }
  return movement({ ...result, description: m.description, unit: m.unit })
}
