import type { FormEvent } from 'react'
import { useId, useRef, useState } from 'react'
import { Dialog } from '../../shared/components/Dialog'
import { REASON_REQUIRED, ReasonField } from '../../shared/forms/ReasonField'
import { useFieldValidation } from '../../shared/forms/useFieldValidation'
import { isApiError } from '../../shared/errors/ApiError'
import { formatPercent } from '../../shared/formatters'
import { useProposePolicyReview } from './hooks'
import type { SimulationDetail } from './types'
import { useOnlineStatus } from '../../shared/hooks/useOnlineStatus'
import { OFFLINE_TITLE, OfflineNote } from '../../shared/components/OfflineNote'

interface Props {
  simulation: SimulationDetail
  onClose: () => void
  onDone: (updated: SimulationDetail) => void
  onSignOut: () => void
}

export function ProposeReviewDialog({ simulation, onClose, onDone, onSignOut }: Props) {
  const titleId = useId()
  const reasonId = useId()
  const [reason, setReason] = useState('')
  const proposal = useProposePolicyReview(simulation.id)

  const error = proposal.error
  const status = isApiError(error) ? error.status : error ? 0 : null
  const fieldError = status === 422 && isApiError(error) ? error.details?.fields?.reason : undefined
  const pending = proposal.isPending
  const formRef = useRef<HTMLFormElement>(null)
  const online = useOnlineStatus()
  const validation = useFieldValidation({ reason: reason.trim() ? undefined : REASON_REQUIRED }, { formRef })
  const reasonError = fieldError || validation.error('reason')

  function submit(event: FormEvent) {
    event.preventDefault()
    if (pending) return
    if (validation.attempt().length > 0) return
    proposal.mutate({ reason: reason.trim() }, { onSuccess: onDone })
  }

  return (
    <Dialog labelledBy={titleId} onClose={onClose} busy={pending}>
      <form ref={formRef} className="action-dialog" onSubmit={submit} noValidate>
        <header className="action-dialog__head">
          <div>
            <h2 id={titleId}>Proponer revisión de política</h2>
            <p>
              <span translate="no">{simulation.id}</span> · servicio {formatPercent(simulation.reference.serviceLevel)} → {formatPercent(simulation.candidate.serviceLevel)}
            </p>
          </div>
          <span className="tag tag--gold">Simulado</span>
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
              <p><strong>Esta simulación cambió.</strong> {error.message}. Recarga la pantalla para ver el estado vigente.</p>
            ) : status === 403 ? (
              <p><strong>Sin permiso para proponer.</strong> Tu rol no incluye esta acción.</p>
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
            <button type="submit" className="btn-primary" disabled={pending || !online} title={online ? undefined : OFFLINE_TITLE} aria-busy={pending}>
              {pending ? 'Procesando…' : 'Confirmar propuesta'}
            </button>
          </div>
        </footer>
      </form>
    </Dialog>
  )
}
