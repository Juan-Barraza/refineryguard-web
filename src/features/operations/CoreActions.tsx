import { useId, useRef, useState, type ReactNode } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Link } from 'react-router-dom'
import { allPages, apiPatch, apiPost, keyHeader, API_BASE } from '../../shared/api/client'
import { today, type Order } from '../../shared/api/catalog'
import { reservations } from '../../shared/api/operations'
import { Dialog } from '../../shared/components/Dialog'
import { useToast } from '../../shared/components/Toast'
import { useSession } from '../auth/session'
import type { RecommendationDetail } from '../recommendations/types'
import type { PlanDetail } from '../maintenance/types'

type Submit = (fields: FormData, key: string, at: string) => Promise<unknown>
const value = (fields: FormData, name: string) => String(fields.get(name) ?? '').trim()
function Action({
  label,
  children,
  send,
  reason = true,
}: {
  label: string
  children?: ReactNode
  send: Submit
  reason?: boolean
}) {
  const id = useId()
  const cache = useQueryClient()
  const { show } = useToast()
  const [open, setOpen] = useState(false)
  const attempt = useRef<{ key: string; at: string }>()
  const mutation = useMutation({
    mutationFn: (form: FormData) => send(form, attempt.current!.key, attempt.current!.at),
    onSuccess: () => {
      setOpen(false)
      show({ message: label + ' · Operación completada' })
      void cache.invalidateQueries()
    },
    onError: (error) => {
      if ('status' in error && error.status === 409) void cache.invalidateQueries()
    },
  })
  return (
    <>
      <button
        className="btn-secondary"
        type="button"
        onClick={() => {
          attempt.current = { key: crypto.randomUUID(), at: new Date().toISOString() }
          mutation.reset()
          setOpen(true)
        }}
      >
        {label}
      </button>
      {open && (
        <Dialog labelledBy={id} onClose={() => setOpen(false)} busy={mutation.isPending}>
          <form
            className="action-dialog"
            onSubmit={(event) => {
              event.preventDefault()
              if (!mutation.isPending) mutation.mutate(new FormData(event.currentTarget))
            }}
          >
            <h2 id={id}>{label}</h2>
            {children}
            {reason && (
              <label>
                Motivo
                <input required name="reason" maxLength={2000} />
              </label>
            )}
            {mutation.error && <p role="alert">{mutation.error.message}</p>}
            <footer className="action-dialog__buttons">
              <button
                className="btn-secondary"
                type="button"
                disabled={mutation.isPending}
                onClick={() => setOpen(false)}
              >
                Cancelar
              </button>
              <button className="btn-primary" disabled={mutation.isPending}>
                Confirmar
              </button>
            </footer>
          </form>
        </Dialog>
      )}
    </>
  )
}
type Notice = {
  id: string
  message?: string
  reason?: string
  purchase_order_id?: string
  job_id?: string
  read_at?: string
}
export function Inbox() {
  const { session } = useSession()
  const cache = useQueryClient()
  const alerts = useQuery({
    queryKey: ['alerts'],
    enabled: !!session?.permissions?.includes('alerts:read'),
    refetchInterval: 60000,
    queryFn: ({ signal }) => allPages<Notice>('/alerts?unread=true', signal),
  })
  const tasks = useQuery({
    queryKey: ['tasks'],
    enabled: !!session?.permissions?.includes('tasks:read'),
    queryFn: ({ signal }) => allPages<Notice>('/tasks?status=OPEN', signal),
  })
  const read = useMutation({
    mutationFn: (id: string) => apiPost('/alerts/' + id + '/read', undefined),
    onSuccess: () => cache.invalidateQueries({ queryKey: ['alerts'] }),
  })
  if (!alerts.data && !tasks.data && !alerts.error && !tasks.error) return null
  return (
    <details className="card detail-card">
      <summary>
        {alerts.data && 'Alertas sin leer · ' + alerts.data.length}{' '}
        {tasks.data && ' Tareas abiertas · ' + tasks.data.length}
      </summary>
      {(read.error || alerts.error || tasks.error) && <p role="alert">No se pudo actualizar la bandeja.</p>}
      {[alerts.data, tasks.data].map((list, n) =>
        list?.map((row) => (
          <p key={n + row.id}>
            {n ? 'Tarea' : 'Alerta'} · {row.message ?? row.reason}{' '}
            {row.purchase_order_id && (
              <Link to={'/purchase-orders/' + encodeURIComponent(row.purchase_order_id)}>{row.purchase_order_id}</Link>
            )}
            {row.job_id && <Link to={'/simulations/' + row.job_id}>Ver análisis</Link>}
            {!n && (
              <button className="btn-secondary" disabled={read.isPending} onClick={() => read.mutate(row.id)}>
                Marcar leída
              </button>
            )}
          </p>
        )),
      )}
    </details>
  )
}
export function NextDecision({ detail }: { detail: RecommendationDetail }) {
  const { session } = useSession()
  const r = detail.core,
    m = detail.material
  if (!r || !m || !session) return null
  const endpoint = '/recommendations/' + r.id + '/'
  const decision = (fields: FormData) => ({ expected_version: r.version, reason: value(fields, 'reason') })
  if (r.status === 'ADIN_APPROVED' && r.action === 'BUY' && r.quantity && session.role === 'MANAGER')
    return (
      <>
        <Action
          label="Aprobar presupuesto"
          send={(f) =>
            apiPost(endpoint + 'approve', { ...decision(f), approved_unit_cost_cop: Number(value(f, 'cost')) })
          }
        >
          <label>
            Tope unitario en COP
            <input name="cost" required type="number" min="0" step="1" defaultValue={m.unit_cost_cop} />
          </label>
        </Action>
        <Action label="Rechazar presupuesto" send={(f) => apiPost(endpoint + 'reject', decision(f))} />
      </>
    )
  if (
    r.status === 'ADIN_APPROVED' &&
    r.action === 'REVIEW_POLICY' &&
    r.proposed_policy &&
    session.permissions?.includes('policy:apply')
  )
    return (
      <Action label="Aplicar política" send={(f) => apiPost(endpoint + 'apply-policy', decision(f))}>
        <p>
          PP · {r.proposed_policy.pp} · SM · {r.proposed_policy.sm}
        </p>
      </Action>
    )
  if (r.status === 'BUDGET_APPROVED' && session.permissions?.includes('purchases:write'))
    return (
      <Action
        label="Emitir orden de compra"
        reason={false}
        send={(f, key) =>
          apiPost(
            '/purchase-orders',
            {
              id: value(f, 'order'),
              supplier_id: value(f, 'supplier'),
              issued_on: today(),
              promised_on: value(f, 'date'),
              items: [
                {
                  material_code: m.code,
                  recommendation_id: r.id,
                  quantity_ordered: r.quantity,
                  unit_price_cop: Number(value(f, 'price')),
                  plan_id: value(f, 'plan') || undefined,
                },
              ],
            },
            undefined,
            keyHeader(key),
          )
        }
      >
        <label>
          Número de orden
          <input required name="order" maxLength={80} />
        </label>
        <label>
          Proveedor
          <input required name="supplier" defaultValue={m.qualified_suppliers[0] ?? m.supplier_id} />
        </label>
        <label>
          Fecha prometida
          <input required name="date" type="date" min={today()} />
        </label>
        <label>
          Precio unitario en COP
          <input
            type="number"
            required
            min="0"
            max={r.budget_unit_cost_cop ?? 0}
            defaultValue={r.budget_unit_cost_cop ?? 0}
            name="price"
          />
        </label>
        <label>
          Plan vinculado (opcional)
          <input name="plan" />
        </label>
      </Action>
    )
  return null
}
export function OrderActions({ order: o }: { order?: Order }) {
  const { session } = useSession()
  if (!o || !['OPEN', 'PARTIALLY_RECEIVED'].includes(o.status)) return null
  const event: Submit = (f, key, at) =>
    apiPost(
      '/purchase-orders/' + encodeURIComponent(o.id) + '/events',
      {
        expected_version: o.version,
        reason: value(f, 'reason'),
        occurred_at: at,
        event_type: f.has('eta') ? 'PROMISE_REVISED' : 'DELAY_REPORTED',
        revised_eta: value(f, 'eta') || undefined,
      },
      undefined,
      keyHeader(key),
    )
  return (
    <div className="proposal__actions">
      {session?.role === 'PROCUREMENT' && (
        <>
          <Action label="Reportar retraso" send={event} />
          <Action label="Actualizar entrega" send={event}>
            <label>
              Nueva fecha
              <input name="eta" required type="date" min={o.issued_on} />
            </label>
          </Action>
        </>
      )}
      {session?.role === 'WAREHOUSE' && (
        <Link to="/procurement" className="btn-secondary">
          Registrar recepción
        </Link>
      )}
    </div>
  )
}
const quantity = (
  <label>
    Cantidad
    <input name="qty" type="number" min="0.000001" step="0.000001" required />
  </label>
)
export function PlanActions({ plan: p }: { plan?: PlanDetail }) {
  const { session } = useSession()
  const canWrite = session?.permissions?.includes('plans:write')
  const canConsume = session?.permissions?.includes('reservations:consume')
  const path = '/plans/' + encodeURIComponent(p?.id ?? '')
  const list = useQuery({
    queryKey: ['reservations', p?.id],
    enabled: !!p?.version && p.rawStatus === 'ACTIVE',
    queryFn: ({ signal }) => reservations(p!.id, signal),
  })
  if (session?.mode !== 'core') return null
  const change = (f: FormData) => ({ expected_version: p?.version, reason: value(f, 'reason') })
  const reservePath = path + '/reservations'
  return (
    <div>
      {canWrite && (
        <Action
          label="Crear plan"
          reason={false}
          send={(f, key) =>
            apiPost(
              '/plans',
              {
                planned_on: today(),
                needed_on: value(f, 'date'),
                items: [{ material_code: value(f, 'code'), quantity: Number(value(f, 'qty')) }],
              },
              undefined,
              keyHeader(key),
            )
          }
        >
          <label>
            Material
            <input name="code" required />
          </label>
          {quantity}
          <label>
            Fecha requerida
            <input name="date" required type="date" min={today()} />
          </label>
        </Action>
      )}
      {p?.rawStatus === 'ACTIVE' && (
        <>
          {canWrite && (
            <>
              <Action label="Reprogramar" send={(f) => apiPatch(path, { ...change(f), needed_on: value(f, 'date') })}>
                <label>
                  Fecha requerida
                  <input name="date" required type="date" defaultValue={p.requiredDate} />
                </label>
              </Action>
              <Action
                label="Reservar"
                send={(f, key) =>
                  apiPost(
                    reservePath,
                    { ...change(f), material_code: value(f, 'code'), quantity: Number(value(f, 'qty')) },
                    undefined,
                    keyHeader(key),
                  )
                }
              >
                <label>
                  Material
                  <select name="code">
                    {p.lines.map((l) => (
                      <option key={l.materialCode}>{l.materialCode}</option>
                    ))}
                  </select>
                </label>
                {quantity}
              </Action>
              <Action label="Marcar ejecutado" send={(f) => apiPatch(path, { ...change(f), status: 'EXECUTED' })} />
            </>
          )}
          {list.error && <p role="alert">No se pudieron consultar las reservas.</p>}
          {list.data?.map((r) => (
            <p key={r.id}>
              {r.material_code} · {r.quantity} en reserva
              {(canWrite || canConsume) && (
                <Action
                  label={canWrite ? 'Liberar' : 'Consumir'}
                  send={(f, key) =>
                    apiPost(
                      reservePath + '/' + r.id + (canWrite ? '/release' : '/consume'),
                      { ...change(f), expected_version: r.plan_version },
                      undefined,
                      keyHeader(key),
                    )
                  }
                />
              )}
            </p>
          ))}
        </>
      )}
    </div>
  )
}
export function Workbook() {
  const { session } = useSession()
  if (session?.mode !== 'core' || session.role !== 'ADMIN') return null
  return (
    <Action
      label="Importar Excel"
      reason={false}
      send={async (f) => {
        const body = new FormData()
        body.append('file', f.get('file')!)
        const res = await fetch(API_BASE + '/imports/workbook', {
          method: 'POST',
          body,
          headers: { Authorization: 'Bearer ' + value(f, 'token') },
        })
        if (!res.ok) throw new Error((await res.json()).message)
      }}
    >
      <label>
        Archivo del reto
        <input type="file" name="file" accept=".xlsx" required />
      </label>
      <label>
        Token de carga
        <input name="token" type="password" autoComplete="off" required />
      </label>
    </Action>
  )
}
