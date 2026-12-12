import { formatCivilDateFull, formatDays } from '../../shared/formatters'
import type { PurchaseOrderDetail } from './types'

/** Promesa original (siempre visible) frente a la ETA revisada. El retraso lo entrega Core. */
export function PromiseEtaPanel({ order }: { order: PurchaseOrderDetail }) {
  const { delayDays, delayCause, promisedDate, revisedEta, status } = order
  return (
    <div className="po-promise">
      <div className="po-promise__box po-promise__box--original">
        <p className="eyebrow">Promesa original</p>
        <p className="po-promise__date">{formatCivilDateFull(promisedDate)}</p>
      </div>

      <div className="po-promise__delta">
        {delayDays != null ? (
          <>
            <p className="po-promise__days">+{formatDays(delayDays)}</p>
            {delayCause && <p className="po-promise__cause">causa: {delayCause}</p>}
          </>
        ) : status === 'LATE' ? (
          <p className="po-promise__none po-promise__none--late">Retrasada, sin ETA nueva</p>
        ) : (
          <p className="po-promise__none">En fecha</p>
        )}
      </div>

      <div className={`po-promise__box po-promise__box--eta${revisedEta ? '' : ' is-empty'}`}>
        <p className="eyebrow">ETA revisada</p>
        <p className="po-promise__date">{revisedEta ? formatCivilDateFull(revisedEta) : 'Sin ETA revisada'}</p>
      </div>
    </div>
  )
}
