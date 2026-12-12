import type { FormEvent } from 'react'
import { useId, useRef, useState } from 'react'
import { Dialog } from '../../shared/components/Dialog'
import { FieldMessage } from '../../shared/forms/FieldMessage'
import { REASON_REQUIRED, ReasonField } from '../../shared/forms/ReasonField'
import { useFieldValidation } from '../../shared/forms/useFieldValidation'
import { isApiError } from '../../shared/errors/ApiError'
import { formatQuantity } from '../../shared/formatters'
import { useRecommendationAction } from './hooks'
import type { RecommendationActionType, RecommendationDetail } from './types'
import { useOnlineStatus } from '../../shared/hooks/useOnlineStatus'
import { OFFLINE_TITLE, OfflineNote } from '../../shared/components/OfflineNote'

const COPY: Record<RecommendationActionType, { title: string; confirm: string; pending: string; button: string }> = {
  approve: { title: 'Aprobar', confirm: 'Confirmar aprobación', pending: 'Aprobando…', button: 'btn-primary' },
  validate: { title: 'Validar', confirm: 'Confirmar validación', pending: 'Validando…', button: 'btn-primary' },
  reject: { title: 'Rechazar', confirm: 'Confirmar rechazo', pending: 'Rechazando…', button: 'btn-danger' },
}

interface Props {
  kind: RecommendationActionType
  detail: RecommendationDetail
  evidenceCount: number
  onClose: () => void
  onDone: (updated: RecommendationDetail) => void
  /** 409: recarga el detalle con la versión vigente. */
  onReload: () => void
  onSignOut: () => void
}

export function ActionDialog({ kind, detail, evidenceCount, onClose, onDone, onReload, onSignOut }: Props) {
  const copy = COPY[kind]
  const titleId = useId()
  const reasonId = useId()
  const [reason, setReason] = useState('')
  const [reviewed, setReviewed] = useState(false)
  const action = useRecommendationAction(detail.id)

  const error = action.error
  const status = isApiError(error) ? error.status : error ? 0 : null
  const conflict = status === 409
  const fieldError = status === 422 ? error && isApiError(error) && error.details?.fields?.reason : undefined
  const pending = action.isPending
  const formRef = useRef<HTMLFormElement>(null)
  const online = useOnlineStatus()
  const reviewedId = useId()
  const validation = useFieldValidation(
    {
      reason: reason.trim() ? undefined : REASON_REQUIRED,
      reviewed: reviewed ? undefined : 'Confirma que revisaste la evidencia.',
    },
    { formRef },
  )
  const reasonError = fieldError || validation.error('reason')
  const reviewedError = validation.error('reviewed')

  function submit(event: FormEvent) {
    event.preventDefault()
    if (pending || conflict) return
    if (validation.attempt().length > 0) return
    action.mutate({ kind, payload: { reason: reason.trim(), version: detail.version } }, { onSuccess: onDone })
  }

  const subtitle = `${detail.title} · ${formatQuantity(detail.quantity, detail.unit)}`

  return (
    <Dialog labelledBy={titleId} onClose={onClose} busy={pending}>
      <form ref={formRef} className="action-dialog" onSubmit={submit} noValidate>
        <header className="action-dialog__head">
          <div>
            <h2 id={titleId}>{copy.title} {detail.id}</h2>
            <p>{subtitle}</p>
          </div>
          <span className="tag tag--gold">Versión v{detail.version}</span>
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
        <div className="action-dialog__field">
          <label className="action-dialog__check">
            <input
              type="checkbox"
              checked={reviewed}
              onChange={(event) => setReviewed(event.target.checked)}
              onBlur={() => validation.touch('reviewed')}
              aria-invalid={reviewedError ? true : undefined}
              aria-describedby={`${reviewedId}-msg`}
              disabled={pending}
            />
            <span>Revisé la evidencia ({evidenceCount} fuentes) y el flujo de aprobación</span>
          </label>
          <FieldMessage id={`${reviewedId}-msg`} error={reviewedError} valid={validation.valid('reviewed')} />
        </div>

        {error && !fieldError && (
          <div className="action-dialog__error" role="alert">
            {conflict ? (
              <>
                <p><strong>Esta recomendación cambió.</strong> Otra persona la actualizó
                  {isApiError(error) && error.details?.currentVersion ? ` a v${error.details.currentVersion}` : ''} mientras la revisabas.
                  Recarga para ver la versión vigente.</p>
                <button type="button" className="btn-secondary" onClick={onReload}>
                  Ver versión {isApiError(error) && error.details?.currentVersion ? `v${error.details.currentVersion}` : 'vigente'}
                </button>
              </>
            ) : status === 403 ? (
              <p><strong>Sin permiso para {kind === 'approve' ? 'aprobar' : kind === 'validate' ? 'validar' : 'rechazar'}.</strong> Tu rol no incluye esta acción.</p>
            ) : status === 401 ? (
              <>
                <p><strong>Tu sesión expiró.</strong> Vuelve a entrar; guardamos esta pantalla para retomarla.</p>
                <button type="button" className="btn-secondary" onClick={onSignOut}>Entrar de nuevo</button>
              </>
            ) : status === 422 ? (
              <p><strong>Revisa los datos.</strong> {error.message}</p>
            ) : (
              <p><strong>No pudimos enviarlo.</strong> Tu motivo se conserva; inténtalo de nuevo en un momento.</p>
            )}
          </div>
        )}

        <OfflineNote />
        <footer className="action-dialog__foot">
          <span className="action-dialog__csrf">Protegido con CSRF · un solo envío</span>
          <div className="action-dialog__buttons">
            <button type="button" className="btn-secondary" onClick={onClose} disabled={pending}>Volver</button>
            <button type="submit" className={copy.button} disabled={pending || conflict || !online} title={online ? undefined : OFFLINE_TITLE} aria-busy={pending}>
              {pending ? copy.pending : copy.confirm}
            </button>
          </div>
        </footer>
      </form>
    </Dialog>
  )
}
