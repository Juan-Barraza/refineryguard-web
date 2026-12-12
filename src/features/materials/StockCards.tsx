import { formatCivilDate, formatInteger } from '../../shared/formatters'
import type { MaterialDetail } from './types'

/** Cifras muy largas (12.500 M, 1.250.000) se achican en vez de partirse a mitad del número. */
function sizeFor(text: string): 'md' | 'sm' | 'xs' {
  if (text.length <= 5) return 'md'
  return text.length <= 7 ? 'sm' : 'xs'
}

function Unit({ unit }: { unit: string }) {
  return <span className="big-figure__unit">{unit}</span>
}

/** Stock físico: la cifra tal cual, con el aviso de agotado cuando Core lo informa. */
export function StockCard({ material }: { material: MaterialDetail }) {
  const empty = material.stockOnHand === 0
  return (
    <section className="card mat-card" aria-labelledby="stock-title">
      <h2 id="stock-title" className="mat-card__label eyebrow">Stock físico</h2>
      <p className={`big-figure big-figure--${sizeFor(formatInteger(material.stockOnHand))}${empty ? ' big-figure--critical' : ''}`}>
        <strong>{formatInteger(material.stockOnHand)}</strong>
        <Unit unit={material.unit} />
      </p>
      {empty && material.stockoutSince && (
        <p className="mat-card__status mat-card__status--critical">
          <span aria-hidden="true">▲</span> Agotado en bodega desde {formatCivilDate(material.stockoutSince)}
        </p>
      )}
    </section>
  )
}

function PolicyBox({ label, reference, proposed }: { label: string; reference: number; proposed: number | null }) {
  return (
    <div className="policy-box">
      <p className="policy-box__label">{label}</p>
      <p className="policy-box__value">
        <span>{formatInteger(reference)}</span>
        {proposed != null && (
          <>
            <span className="policy-box__arrow" aria-hidden="true">→</span>
            <span className="policy-box__proposed">{formatInteger(proposed)}</span>
          </>
        )}
      </p>
      <p className="policy-box__hint">{proposed != null ? 'referencia → propuesta' : 'referencia'}</p>
    </div>
  )
}

/**
 * Posición de inventario: stock, tránsito y posición como los entrega Core, en tres valores separados.
 * La interfaz no suma: el «+» y el «=» solo ordenan la lectura.
 */
export function PositionCard({ material }: { material: MaterialDetail }) {
  const { policy } = material
  const digits = [material.stockOnHand, material.inTransit, material.position].map((n) => formatInteger(n).length).reduce((a, b) => a + b, 0)
  return (
    <section className="card mat-card mat-card--position" aria-labelledby="position-title">
      <h2 id="position-title" className="mat-card__label eyebrow eyebrow--gold">Posición de inventario</h2>
      <p className={`equation${digits > 14 ? ' equation--long' : ''}`}>
        <span className={`equation__part${material.stockOnHand === 0 ? ' equation__part--critical' : ''}`}>
          <span className="sr-only">Stock físico </span>
          {formatInteger(material.stockOnHand)}
        </span>
        <span className="equation__sign" aria-hidden="true">+</span>
        <span className={`equation__part${material.inTransit > 0 ? ' equation__part--transit' : ''}`}>
          <span className="sr-only">, en tránsito </span>
          {formatInteger(material.inTransit)}
        </span>
        <span className="equation__sign" aria-hidden="true">=</span>
        <span className="equation__result">
          <span className="sr-only">, posición </span>
          {formatInteger(material.position)}
        </span>
        <Unit unit={material.unit} />
      </p>
      {policy ? (
        <div className="policy-row">
          <PolicyBox label="Punto de pedido" reference={policy.reference.pp} proposed={policy.proposed?.pp ?? null} />
          <PolicyBox label="Stock de seguridad" reference={policy.reference.sm} proposed={policy.proposed?.sm ?? null} />
        </div>
      ) : (
        <div className="policy-row policy-row--single">
          <div className="policy-box">
            <p className="policy-box__label">Política PP / SM</p>
            <p className="policy-box__value policy-box__value--na">No aplica (D/E)</p>
          </div>
        </div>
      )}
    </section>
  )
}

export function TransitCard({ material }: { material: MaterialDetail }) {
  const inTransit = material.inTransit > 0
  return (
    <section className="card mat-card" aria-labelledby="transit-title">
      <h2 id="transit-title" className="mat-card__label eyebrow">En tránsito</h2>
      <p className={`big-figure big-figure--${sizeFor(formatInteger(material.inTransit))}${inTransit ? ' big-figure--transit' : ' big-figure--muted'}`}>
        <strong>{formatInteger(material.inTransit)}</strong>
        <Unit unit={material.unit} />
      </p>
      {inTransit && material.inTransitRef ? (
        <p className="mat-card__status mat-card__status--transit">
          <span aria-hidden="true">◆</span> {material.inTransitRef}
          {material.eta ? ` · ETA revisada ${formatCivilDate(material.eta)}` : ''}
        </p>
      ) : (
        !inTransit && <p className="mat-card__status">Sin órdenes en tránsito</p>
      )}
    </section>
  )
}
