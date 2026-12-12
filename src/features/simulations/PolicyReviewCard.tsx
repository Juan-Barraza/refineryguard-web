import { useState } from 'react'
import { Link } from 'react-router-dom'
import { useToast } from '../../shared/components/Toast'
import { formatBogotaStamp, formatInteger, pluralize } from '../../shared/formatters'
import { useSession } from '../auth/session'
import { useUndoProposal } from './hooks'
import { canProposePolicyReview } from './permissions'
import { ProposeReviewDialog } from './ProposeReviewDialog'
import type { SimulationDetail } from './types'
import { useOnlineStatus } from '../../shared/hooks/useOnlineStatus'
import { OFFLINE_TITLE, OfflineNote } from '../../shared/components/OfflineNote'

export function PolicyReviewCard({ simulation, disabled }: { simulation: SimulationDetail; disabled: boolean }) {
  const { session, signOut } = useSession()
  const { show } = useToast()
  const undo = useUndoProposal(simulation.id)
  const [open, setOpen] = useState(false)
  const online = useOnlineStatus()
  const canPropose = Boolean(session && canProposePolicyReview(session.role))
  const { proposal } = simulation

  function done(updated: SimulationDetail) {
    setOpen(false)
    const count = updated.proposal?.recommendationCount ?? 0
    const message = `Propuesta enviada: ${formatInteger(count)} ${pluralize(count, 'recomendación', 'recomendaciones')} de revisión de política.`
    show(session?.mode === 'demo' ? { message, actionLabel: 'Deshacer', onAction: undo, duration: 5000 } : { message, duration: 5000 })
  }

  if (proposal) {
    const count = proposal.recommendationCount
    return (
      <section className="card sim-review sim-review--sent" aria-labelledby="sim-review-title">
        <h2 id="sim-review-title" className="detail-card__title">Propuesta enviada</h2>
        <p className="sim-review__text">
          {formatInteger(count)} {pluralize(count, 'recomendación', 'recomendaciones')} de revisión de política · {formatBogotaStamp(proposal.sentAt)}
        </p>
        <Link to="/recommendations?action=REVIEW_POLICY" className="text-link">Ver en Recomendaciones →</Link>
      </section>
    )
  }

  if (session?.mode==='core') return <section className="card sim-review">
    <h2 className="detail-card__title">Revisión de política</h2>
    <p>Core registra automáticamente las propuestas del análisis. No hay cambios de política para revisar en este trabajo.</p>
    <Link to="/recommendations" className="text-link">Ver recomendaciones →</Link>
  </section>

  if (!canPropose) {
    return (
      <section className="card sim-review" aria-labelledby="sim-review-title">
        <h2 id="sim-review-title" className="detail-card__title">Revisión de política</h2>
        <p className="sim-review__text">Solo Planeación puede llevar la candidata a revisión. Tú ves el resultado en modo consulta.</p>
      </section>
    )
  }

  return (
    <section className="card sim-review" aria-labelledby="sim-review-title">
      <h2 id="sim-review-title" className="detail-card__title">¿Llevar la candidata a revisión?</h2>
      <p className="sim-review__text">
        Se crea una recomendación de «Revisar política» por material. Ingeniería valida y Planeación aprueba; nada cambia en SAP desde aquí.
      </p>
      <div className="sim-review__buttons">
        <button type="button" className="btn-secondary" disabled title="Aún no hay pantalla para crear simulaciones" aria-describedby="sim-dup-note">
          Duplicar supuestos
        </button>
        <button type="button" className="btn-primary" disabled={disabled || !online} title={online ? undefined : OFFLINE_TITLE} onClick={() => setOpen(true)}>
          Proponer revisión de política
        </button>
      </div>
      <p id="sim-dup-note" className="sim-review__note">Duplicar supuestos se activa cuando exista la pantalla para crear simulaciones.</p>
      {open && <ProposeReviewDialog simulation={simulation} onClose={() => setOpen(false)} onDone={done} onSignOut={signOut} />}
    </section>
  )
}
