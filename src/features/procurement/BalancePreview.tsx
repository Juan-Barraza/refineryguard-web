import { Skeleton } from '../../shared/components/Skeleton'
import { ACTION_LABEL } from '../../shared/labels'
import type { ActionType } from '../../shared/types/domain'
import { formatMovementNumber, formatMovementQuantity } from './format'
import type { MovementPreview } from './types'

export type PreviewState =
  | { kind: 'idle'; hint?: string }
  | { kind: 'loading' }
  | { kind: 'unavailable' }
  | { kind: 'error'; onRetry: () => void }
  | { kind: 'ready'; preview: MovementPreview }

/** «6 → 18», o «18 = 18» cuando no cambia. */
function Change({ before, after }: { before: number; after: number }) {
  if (before === after) return <>{formatMovementNumber(before)} = {formatMovementNumber(after)}</>
  return <>{formatMovementNumber(before)} <span aria-hidden="true">→</span><span className="sr-only"> pasa a </span> {formatMovementNumber(after)}</>
}

function tone(before: number, after: number): string {
  return after > before ? 'is-up' : after < before ? 'is-down' : ''
}

function actionLabel(action: string): string {
  return ACTION_LABEL[action as ActionType] ?? action
}

/** Saldo resultante · vista previa. La cifra la entrega Core; aquí solo se presenta. */
export function BalancePreview({ state }: { state: PreviewState }) {
  return (
    <section className="pc-preview" aria-labelledby="pc-preview-title" aria-live="polite">
      <p id="pc-preview-title" className="pc-preview__eyebrow">Saldo resultante · vista previa</p>

      {state.kind === 'idle' && <p className="pc-preview__empty">{state.hint ?? 'Elige un material y una cantidad para ver el saldo.'}</p>}

      {state.kind === 'loading' && (
        <div className="pc-preview__body" aria-busy="true">
          <p className="sr-only" role="status">Calculando el saldo…</p>
          <Skeleton width={220} height={64} radius={12} />
          <Skeleton width={160} height={16} />
          <div className="pc-preview__facts" aria-hidden="true">
            {[0, 1, 2].map((i) => <Skeleton key={i} height={68} radius={12} />)}
          </div>
        </div>
      )}

      {state.kind === 'unavailable' && <p className="pc-preview__empty">El saldo se confirma al registrar.</p>}

      {state.kind === 'error' && (
        <div className="pc-preview__empty">
          <p>No pudimos calcular el saldo. Vuelve a intentarlo.</p>
          <button type="button" className="btn-secondary pc-preview__retry" onClick={state.onRetry}>Reintentar</button>
        </div>
      )}

      {state.kind === 'ready' && <PreviewBody preview={state.preview} />}
    </section>
  )
}

function PreviewBody({ preview }: { preview: MovementPreview }) {
  const { before, after, unit, location, closes, warnings } = preview
  const closing = closes.purchaseOrderId
  return (
    <div className="pc-preview__body">
      <p className="pc-preview__big" data-testid="preview-balance">
        <span className="pc-preview__from">{formatMovementNumber(before.onHand)}</span>
        <span className="pc-preview__arrow" aria-hidden="true">→</span>
        <span className="sr-only"> a </span>
        <span className="pc-preview__to">{formatMovementNumber(after.onHand)}</span>
        <span className="pc-preview__unit" translate="no">{unit}</span>
      </p>
      {location && <p className="pc-preview__where">Stock físico en {location}</p>}

      <dl className="pc-preview__facts">
        <div className="pc-fact"><dt>Físico</dt><dd className={tone(before.onHand, after.onHand)}><Change before={before.onHand} after={after.onHand} /></dd></div>
        <div className="pc-fact"><dt>Tránsito</dt><dd className="is-transit"><Change before={before.inTransit} after={after.inTransit} /></dd></div>
        <div className="pc-fact"><dt>Posición</dt><dd><Change before={before.position} after={after.position} /></dd></div>
      </dl>

      {warnings.map((warning) => (
        <p key={warning.message} className={`pc-preview__note ${warning.blocking ? 'is-blocking' : 'is-warning'}`} role={warning.blocking ? 'alert' : 'status'}>
          <span aria-hidden="true">{warning.blocking ? '!' : '•'}</span> {warning.message}
        </p>
      ))}

      {(closing || closes.recommendation) && (
        <p className="pc-preview__note is-closes">
          <span aria-hidden="true">✓</span>{' '}
          Cierra {closing && <span translate="no">{closing}</span>}
          {closing && closes.recommendation && ' y la recomendación '}
          {closes.recommendation && (
            <>
              <span translate="no">{closes.recommendation.id}</span>
              {' '}({actionLabel(closes.recommendation.action)}{closes.recommendation.quantity != null ? ` ${formatMovementQuantity(closes.recommendation.quantity, unit)}` : ''})
            </>
          )}
        </p>
      )}
    </div>
  )
}
