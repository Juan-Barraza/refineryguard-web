import type { FormEvent } from 'react'
import { useId, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { Dialog } from '../../shared/components/Dialog'
import { REASON_REQUIRED, ReasonField } from '../../shared/forms/ReasonField'
import { useFieldValidation } from '../../shared/forms/useFieldValidation'
import { isApiError } from '../../shared/errors/ApiError'
import { formatQuantity } from '../../shared/formatters'
import { newIdempotencyKey, useOrderEvent } from './hooks'
import type { OrderEventKind, PurchaseOrderDetail } from './types'
import { useOnlineStatus } from '../../shared/hooks/useOnlineStatus'
import { OFFLINE_TITLE, OfflineNote } from '../../shared/components/OfflineNote'

const COPY: Record<OrderEventKind, { title: string; label: string; confirm: string; button: string }> = {
  evidence: { title: 'Registrar evidencia', label: 'Evidencia (obligatoria)', confirm: 'Registrar evidencia', button: 'btn-primary' },
  alternative: { title: 'Alternativa homologada', label: 'Motivo (obligatorio)', confirm: 'Solicitar alternativa', button: 'btn-primary' },
  expedite: { title: 'Gestionar entrega anticipada', label: 'Motivo (obligatorio)', confirm: 'Solicitar entrega anticipada', button: 'btn-primary' },
}

interface Props {
  kind: OrderEventKind
  order: PurchaseOrderDetail
  onClose: () => void
  onDone: (kind: OrderEventKind, updated: PurchaseOrderDetail) => void
  onSignOut: () => void
}

/** Un componente, tres variantes. La clave de idempotencia nace al abrir: un reintento la reutiliza. */
export function OrderActionDialog({ kind, order, onClose, onDone, onSignOut }: Props) {
  const copy = COPY[kind]
  const titleId = useId()
  const reasonId = useId()
  const [reason, setReason] = useState('')
  const [idempotencyKey] = useState(newIdempotencyKey)
  const event = useOrderEvent(order.id)

  const existing = kind === 'alternative' ? order.alternativeRequest : null
  const error = event.error
  const status = isApiError(error) ? error.status : error ? 0 : null
  const fieldError = status === 422 && isApiError(error) ? error.details?.fields?.reason : undefined
  const pending = event.isPending
  const formRef = useRef<HTMLFormElement>(null)
  const online = useOnlineStatus()
  const validation = useFieldValidation(
    { reason: reason.trim() ? undefined : kind === 'evidence' ? 'Describe la evidencia: queda en el registro.' : REASON_REQUIRED },
    { formRef },
  )
  const reasonError = fieldError || validation.error('reason')

  function submit(submitEvent: FormEvent) {
    submitEvent.preventDefault()
    if (pending || existing) return
    if (validation.attempt().length > 0) return
    event.mutate({ kind, reason: reason.trim(), idempotencyKey }, { onSuccess: (updated) => onDone(kind, updated) })
  }

  return (
    <Dialog labelledBy={titleId} onClose={onClose} busy={pending}>
      <form ref={formRef} className="action-dialog" onSubmit={submit} noValidate>
        <header className="action-dialog__head">
          <div>
            <h2 id={titleId}>{copy.title} · <span translate="no">{order.id}</span></h2>
            <p>{order.materialCode} · {formatQuantity(order.quantity, order.unit)}</p>
          </div>
        </header>

        {existing && (
          <div className="action-dialog__error" role="status">
            <p>
              <strong>Ya hay una solicitud en curso.</strong> <span translate="no">{existing.id}</span> espera aprobación; no se crea otra.
            </p>
            <Link to={`/materials/${encodeURIComponent(order.materialCode)}`} className="text-link" onClick={onClose}>
              Ver {order.materialCode} →
            </Link>
          </div>
        )}

        <ReasonField
          id={reasonId}
          label={copy.label}
          value={reason}
          onChange={setReason}
          onBlur={() => validation.touch('reason')}
          error={reasonError}
          valid={validation.valid('reason')}
          disabled={pending || Boolean(existing)}
        />
        {error && !fieldError && (
          <div className="action-dialog__error" role="alert">
            {status === 409 ? (
              <p><strong>Esta orden cambió.</strong> {error.message}. Recarga la pantalla para ver el estado vigente.</p>
            ) : status === 403 ? (
              <p><strong>Sin permiso para esta acción.</strong> Tu rol no la incluye.</p>
            ) : status === 401 ? (
              <>
                <p><strong>Tu sesión expiró.</strong> Vuelve a entrar; guardamos esta pantalla para retomarla.</p>
                <button type="button" className="btn-secondary" onClick={onSignOut}>Entrar de nuevo</button>
              </>
            ) : status === 422 ? (
              <p><strong>Revisa los datos.</strong> {error.message}</p>
            ) : (
              <p><strong>No pudimos enviarlo.</strong> Tu texto se conserva; inténtalo de nuevo en un momento.</p>
            )}
          </div>
        )}

        <OfflineNote />
        <footer className="action-dialog__foot">
          <span className="action-dialog__csrf">Protegido con CSRF · un solo envío</span>
          <div className="action-dialog__buttons">
            <button type="button" className="btn-secondary" onClick={onClose} disabled={pending}>Volver</button>
            <button type="submit" className={copy.button} disabled={pending || Boolean(existing) || !online} title={online ? undefined : OFFLINE_TITLE} aria-busy={pending}>
              {pending ? 'Procesando…' : copy.confirm}
            </button>
          </div>
        </footer>
      </form>
    </Dialog>
  )
}
