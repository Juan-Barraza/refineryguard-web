import { formatPercent } from '../../shared/formatters'
import type { AnalysisPhase } from './hooks'
import type { AnalysisJob } from './types'

interface Props {
  phase: AnalysisPhase
  job: AnalysisJob | null
  jobId: string | null
  requestFailed: boolean
  onRetry: () => void
}

/** idle → no se dibuja; RUNNING → barra con porcentaje; FAILED → mensaje y reintento. */
export function AnalysisBanner({ phase, job, jobId, requestFailed, onRetry }: Props) {
  if (phase === 'idle') return null

  if (phase === 'failed') {
    return (
      <div className="analysis-banner analysis-banner--failed" role="alert">
        <span className="analysis-banner__chip">Falló</span>
        <p className="analysis-banner__text">
          <strong>Analítica no disponible.</strong>{' '}
          {requestFailed
            ? 'No pudimos iniciar o consultar el análisis.'
            : `El análisis no pudo terminar${jobId ? ` (${jobId})` : ''}.`}{' '}
          Los datos de Core siguen disponibles.
        </p>
        <button type="button" className="btn-secondary" onClick={onRetry}>
          Reintentar análisis
        </button>
      </div>
    )
  }

  const progress = job?.progress ?? null
  const percent = progress == null ? null : Math.round(progress * 100)
  return (
    <div className="analysis-banner" role="status" aria-live="polite">
      <span className="analysis-banner__chip">En curso</span>
      <p className="analysis-banner__text">
        Análisis en curso{job ? ` · ${job.materials} materiales · ${job.months} meses` : ''}
      </p>
      <div
        className="analysis-banner__track"
        role="progressbar"
        aria-label="Avance del análisis"
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={percent ?? undefined}
      >
        <span className="analysis-banner__bar" style={{ width: `${percent ?? 8}%` }} data-indeterminate={percent == null} />
      </div>
      <span className="analysis-banner__percent">{progress == null ? '…' : formatPercent(progress)}</span>
    </div>
  )
}
