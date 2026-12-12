import { Link } from 'react-router-dom'
import { formatBogotaDateTimeFull } from '../../shared/formatters'
import { MOVEMENT_TYPE_LABEL } from '../../shared/labels'
import { formatMovementQuantity, formatSignedMovement } from './format'
import type { Movement } from './types'

function documentLabel(movement: Movement): string {
  const { ref, partial, kind } = movement.document
  if (kind === 'ADJUSTMENT') return ref
  return partial ? `${ref} (parcial)` : ref
}

/** «Últimos movimientos»: una fila por movimiento. El signo de la cantidad lo envía Core; aquí solo se colorea. */
export function MovementsTable({ rows }: { rows: Movement[] }) {
  return (
    <div className="pc-table-scroll">
      <table className="pc-table" aria-label="Últimos movimientos de bodega">
        <thead>
          <tr>
            <th scope="col">Fecha y hora</th>
            <th scope="col">Tipo</th>
            <th scope="col">Material</th>
            <th scope="col" className="is-right">Cantidad</th>
            <th scope="col" className="is-right">Saldo resultante</th>
            <th scope="col">Documento</th>
            <th scope="col">Registró</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => {
            const meta = MOVEMENT_TYPE_LABEL[row.type]
            return (
              <tr key={row.id} className="pc-table-row">
                <td className="pc-cell pc-cell--when" data-label="Fecha y hora">{formatBogotaDateTimeFull(row.at)}</td>
                <td className="pc-cell pc-cell--type" data-label="Tipo">
                  <span className={`pc-type pc-type--${row.type}`}><span aria-hidden="true">{meta.icon}</span> {meta.label}</span>
                </td>
                <td className="pc-cell pc-cell--material" data-label="Material" title={`${row.materialCode} · ${row.description}`}>
                  <Link to={`/materials/${encodeURIComponent(row.materialCode)}`} className="pc-cell__link">
                    <span translate="no">{row.materialCode}</span> · {row.description}
                  </Link>
                </td>
                <td className={`pc-cell pc-cell--num ${row.quantity < 0 ? 'is-out' : 'is-in'}`} data-label="Cantidad">{formatSignedMovement(row.quantity, row.unit)}</td>
                <td className="pc-cell pc-cell--num pc-cell--balance" data-label="Saldo resultante">{formatMovementQuantity(row.balanceAfter, row.unit)}</td>
                <td className="pc-cell pc-cell--doc" data-label="Documento" title={documentLabel(row)} translate="no">{documentLabel(row)}</td>
                <td className="pc-cell pc-cell--who" data-label="Registró" title={row.recordedBy}>{row.recordedBy}</td>
              </tr>
            )
          })}
        </tbody>
      </table>
    </div>
  )
}
