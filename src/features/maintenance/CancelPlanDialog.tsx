import type { FormEvent } from 'react'
import { useId, useRef, useState } from 'react'
import { Dialog } from '../../shared/components/Dialog'
import { REASON_REQUIRED, ReasonField } from '../../shared/forms/ReasonField'
import { useFieldValidation } from '../../shared/forms/useFieldValidation'
import { isApiError } from '../../shared/errors/ApiError'
import { newIdempotencyKey } from '../purchase-orders/hooks'
import { useCancelPlan } from './hooks'
import type { PlanDetail } from './types'
import { useOnlineStatus } from '../../shared/hooks/useOnlineStatus'
import { OFFLINE_TITLE, OfflineNote } from '../../shared/components/OfflineNote'

interface Props {
  plan: PlanDetail
  onClose: () => void
  onDone: (cancelled: PlanDetail) => void
  onSignOut: () => void
}

/** Motivo obligatorio y un solo envío. La clave de idempotencia nace al abrir: un reintento la reutiliza. */
export function CancelPlanDialog({ plan, onClose, onDone, onSignOut }: Props) {
  const titleId = useId()
  const reasonId = useId()
  const [reason, setReason] = useState('')
  const [idempotencyKey] = useState(newIdempotencyKey)
  const cancel = useCancelPlan(plan.id)

  const error = cancel.error
  const status = isApiError(error) ? error.status : error ? 0 : null
  const fieldError = status === 422 && isApiError(error) ? error.details?.fields?.reason : undefined
  const pending = cancel.isPending
  const formRef = useRef<HTMLFormElement>(null)
  const online = useOnlineStatus()
  const validation = useFieldValidation({ reason: reason.trim() ? undefined : REASON_REQUIRED }, { formRef })
  const reasonError = fieldError || validation.error('reason')

  function submit(event: FormEvent) {
    event.preventDefault()
    if (pending) return
    if (validation.attempt().length > 0) return
    cancel.mutate({ reason: reason.trim(), idempotencyKey }, { onSuccess: onDone })
  }

  return (
    <Dialog labelledBy={titleId} onClose={onClose} busy={pending}>
      <form ref={formRef} className="action-dialog" onSubmit={submit} noValidate>
        <header className="action-dialog__head">
          <div>
            <h2 id={titleId}>Cancelar el plan <span translate="no">{plan.id}</span></h2>
            <p>{plan.title}</p>
          </div>
        </header>

        <ReasonField
          id={reasonId}
          label='Motivo (obligatorio)'
          value={reason}
          onChange={setReason}
          onBlur={() => validation.touch('reason')}
          error={reasonError}
          valid={validation.valid('reason')}
          disabled={pending}
        />
        {error && !fieldError && (
          <div className="action-dialog__error" role="alert">
            {status === 409 ? (
              <p><strong>Este plan cambió.</strong> {error.message}. Recarga la pantalla para ver el estado vigente.</p>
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
              <p><strong>No pudimos cancelar el plan.</strong> Tu texto se conserva; inténtalo de nuevo en un momento.</p>
            )}
          </div>
        )}

        <OfflineNote />
        <footer className="action-dialog__foot">
          <span className="action-dialog__csrf">Protegido con CSRF · un solo envío</span>
          <div className="action-dialog__buttons">
            <button type="button" className="btn-secondary" onClick={onClose} disabled={pending}>Volver</button>
            <button type="submit" className="btn-danger" disabled={pending || !online} title={online ? undefined : OFFLINE_TITLE} aria-busy={pending}>
              {pending ? 'Procesando…' : 'Cancelar plan'}
            </button>
          </div>
        </footer>
      </form>
    </Dialog>
  )
}
