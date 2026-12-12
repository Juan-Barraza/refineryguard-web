import { ACTION_LABEL, RISK_META } from '../../shared/labels'
import type { MaterialListItem } from './types'

const BOM = '\uFEFF'
const SEPARATOR = ';'

/**
 * Una celda de texto: comillas escapadas y, si empieza por un carácter que Excel interpreta como fórmula
 * (`= + - @`, tabulación o retorno), se antepone un apóstrofo para que se lea como texto.
 */
export function csvText(value: string | null | undefined): string {
  let text = value ?? ''
  if (/^[=+\-@\t\r]/.test(text)) text = `'${text}`
  return /[;"\r\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text
}

/** Las cantidades son números de Core: van tal cual, sin comillas. */
function csvNumber(value: number | null | undefined): string {
  return value == null ? '' : String(value)
}

/**
 * CSV del catálogo: separador `;` y BOM para que Excel en es-CO abra tildes y columnas bien.
 * En modo demo añade la columna «Origen» para que el archivo nunca pase por dato real.
 */
export function toCsv(items: MaterialListItem[], options: { demo?: boolean } = {}): string {
  const header = ['Código', 'Descripción', 'Clase', 'Unidad', 'Stock físico', 'Tránsito', 'Posición', 'PP', 'SM', 'Acción sugerida', 'Compra sugerida', 'Plan', 'Riesgo']
  if (options.demo) header.push('Origen')
  const lines = [header.map(csvText).join(SEPARATOR)]
  for (const item of items) {
    const cells = [
      csvText(item.code),
      csvText(item.description),
      csvText(item.materialClass),
      csvText(item.unit),
      csvNumber(item.stockOnHand),
      csvNumber(item.inTransit),
      csvNumber(item.position),
      csvNumber(item.policy?.pp),
      csvNumber(item.policy?.sm),
      csvText(item.suggestion ? ACTION_LABEL[item.suggestion.action] : ''),
      csvNumber(item.suggestion?.quantity),
      csvText(item.suggestion?.planRef),
      csvText(RISK_META[item.risk].label),
    ]
    if (options.demo) cells.push('demo')
    lines.push(cells.join(SEPARATOR))
  }
  return `${BOM}${lines.join('\r\n')}\r\n`
}

/** `materiales-2026-12-11.csv`, o `materiales-DEMO-2026-12-11.csv` en modo demo. */
export function csvFileName(date: Date, demo: boolean): string {
  const day = [date.getFullYear(), String(date.getMonth() + 1).padStart(2, '0'), String(date.getDate()).padStart(2, '0')].join('-')
  return `materiales-${demo ? 'DEMO-' : ''}${day}.csv`
}

/** Entrega el archivo al navegador. Separado de `toCsv` para poder probar este sin DOM. */
export function downloadCsv(content: string, fileName: string): void {
  const url = URL.createObjectURL(new Blob([content], { type: 'text/csv;charset=utf-8' }))
  const link = document.createElement('a')
  link.href = url
  link.download = fileName
  document.body.appendChild(link)
  link.click()
  link.remove()
  setTimeout(() => URL.revokeObjectURL(url), 0)
}
