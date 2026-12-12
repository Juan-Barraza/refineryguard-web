import { apiGet, apiPost, allPages } from './client'
import { catalog, openOrders, eta, today, type Rec, type Order } from './catalog'
import { ApiError } from '../errors/ApiError'
import type { AssistantQuestion, AssistantAnswer } from '../../features/assistant/types'
import type { SimulationDetail, PolicyResult } from '../../features/simulations/types'

type Metric = { p50: number | string | null }
type Scenario = { metrics: Record<'service' | 'inventory_value' | 'shortage_months' | 'cost', Metric | null> }
interface Job {
  job_id: string
  status: 'QUEUED' | 'RUNNING' | 'SUCCEEDED' | 'FAILED'
  completed_at: string | null
  as_of: string
  parameters: { seed: number; iterations: number; horizon_months: number; model_version: string | null }
  result: Rec[] | null
  indicators:
    | { material_code: string; simulation: { reference: Scenario | null; optimized: Scenario | null } | null }[]
    | null
}
function median(s: Scenario | null | undefined, key: keyof Scenario['metrics']) {
  const value = s?.metrics[key]?.p50
  return value == null ? null : Number(value)
}
export async function simulation(id: string, signal?: AbortSignal): Promise<SimulationDetail> {
  const [job, ms] = await Promise.all([apiGet<Job>('/jobs/' + encodeURIComponent(id), signal), catalog(signal)])
  const params = job.parameters
  const data = job.indicators ?? []
  function aggregate(which: 'reference' | 'optimized'): PolicyResult {
    function sum(key: keyof Scenario['metrics']) {
      const values = data.flatMap((i) => {
        if (!i.simulation?.reference || !i.simulation.optimized) return []
        const v = median(i.simulation[which], key)
        return v == null ? [] : [v]
      })
      if (!values.length) return null
      return values.reduce((n, v) => n + v, 0) / (key === 'service' ? values.length : 1)
    }
    return {
      serviceLevel: sum('service'),
      shortfallMaterialMonths: sum('shortage_months'),
      avgCapitalCop: sum('inventory_value'),
      hypotheticalCostCop: sum('cost'),
    }
  }
  const reference = aggregate('reference'),
    candidate = aggregate('optimized')
  const delta = { ...candidate }
  for (const key of Object.keys(delta) as (keyof PolicyResult)[]) {
    const a = reference[key],
      b = candidate[key]
    delta[key] = a == null || b == null ? null : b - a
  }
  function period(offset: number) {
    const d = new Date(job.as_of)
    d.setUTCMonth(d.getUTCMonth() + offset, 1)
    return d.toISOString().slice(0, 7)
  }
  const proposals = job.result?.filter((r) => r.action === 'REVIEW_POLICY') ?? []
  return {
    id: job.job_id,
    status: job.status === 'QUEUED' ? 'RUNNING' : job.status,
    finishedAt: job.completed_at,
    progress: null,
    assumptions: {
      iterations: params.iterations,
      seed: params.seed,
      analyticsVersion: params.model_version ?? '—',
      costScenario: 'BASE',
      horizonMonths: params.horizon_months,
      periodFrom: period(1),
      periodTo: period(params.horizon_months),
    },
    monthly: [],
    reference,
    candidate,
    delta,
    byMaterial: data.map((i) => ({
      code: i.material_code,
      description: ms.find((m) => m.code === i.material_code)?.description ?? i.material_code,
      reference: median(i.simulation?.reference, 'service'),
      candidate: median(i.simulation?.optimized, 'service'),
    })),
    proposal: proposals.length ? { sentAt: proposals[0].created_at, recommendationCount: proposals.length } : null,
  }
}

export async function askCore({ question, context }: AssistantQuestion, signal: AbortSignal): Promise<AssistantAnswer> {
  const ms = await catalog(signal)
  const text = question.toUpperCase()
  let codes = ms.filter((m) => text.split(/[^A-Z0-9_-]+/).includes(m.code.toUpperCase())).map((m) => m.code)
  if (!codes.length && /\bMAT-\d+/i.test(question)) throw new ApiError(422, 'El código no existe en el catálogo.')
  if (!codes.length && context) {
    const ref = encodeURIComponent(context.ref)
    if (context.kind === 'MATERIAL') codes = [context.ref]
    if (context.kind === 'RECOMMENDATION')
      codes = [(await apiGet<Rec>('/recommendations/' + ref, signal)).material_code]
    if (context.kind === 'PURCHASE_ORDER' || context.kind === 'PLAN') {
      const path = context.kind === 'PLAN' ? '/plans' : '/purchase-orders'
      codes =
        (await allPages<Pick<Order, 'id' | 'items'>>(path, signal))
          .find((o) => o.id === context.ref)
          ?.items.map((i) => i.material_code) ?? []
    }
    if (context.kind === 'SUPPLIER') codes = ms.filter((m) => m.supplier_id === context.ref).map((m) => m.code)
  }
  if (!codes.length && !context && /atras|retras/i.test(question)) {
    codes = (await openOrders(signal))
      .filter((o) => eta(o) < today())
      .flatMap((o) => o.items.map((i) => i.material_code))
    if (!codes.length) throw new ApiError(422, 'No hay órdenes abiertas vencidas para consultar.')
  }
  if (!codes.length && !context && /acción|faltante|reponer|priori/i.test(question)) {
    codes = ms
      .filter((m) => m.policy?.pp != null && m.inventory_position <= m.policy.pp)
      .sort((a, b) => a.inventory_position - b.inventory_position)
      .map((m) => m.code)
  }
  if (!codes.length) throw new ApiError(422, 'Indica un código de material o abre su ficha para consultar el contexto.')
  const selected = [...new Set(codes)]
  const refs = selected.slice(0, 16).map((code) => ({ code, evidence_id: 'material:' + code }))
  const response = await apiPost<{
    provider: 'gemini' | 'local'
    answer: string
    evidence_ids: string[]
    warnings: string[]
  }>('/assistant/chat', { question, context: refs }, signal)
  const evidence = response.evidence_ids.flatMap((id) => {
    const ref = refs.find((r) => r.evidence_id === id)
    return ref ? [{ id, label: ref.code, target: { kind: 'MATERIAL' as const, ref: ref.code } }] : []
  })
  return {
    id: crypto.randomUUID(),
    engine: response.provider === 'gemini' ? 'LLM' : 'RULES',
    asOf: new Date().toISOString(),
    evidence,
    summary: [
      response.answer,
      ...(selected.length > 16 ? ['Se consultaron 16 de ' + selected.length + ' materiales.'] : []),
      ...response.warnings.map((w) => w.replace(/_/g, ' ').toLowerCase()),
    ],
    actions: evidence.map((e) => ({ kind: 'OPEN', label: 'Ver ' + e.label, target: e.target })),
  }
}
