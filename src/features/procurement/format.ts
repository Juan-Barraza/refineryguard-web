const NBSP = ' '
const MINUS = '−'
/** Cantidades de bodega: hasta dos decimales (metros, litros). */
const quantity = new Intl.NumberFormat('es-CO', { maximumFractionDigits: 2 })

export function formatMovementNumber(value: number): string {
  return quantity.format(value).replace('-', MINUS)
}

export function formatMovementQuantity(value: number, unit: string): string {
  return `${formatMovementNumber(value)}${NBSP}${unit}`
}

/** Con signo real: −1 UND, +120 M. El signo lo envía Core. */
export function formatSignedMovement(value: number, unit: string): string {
  const sign = value > 0 ? '+' : value < 0 ? MINUS : ''
  return `${sign}${quantity.format(Math.abs(value))}${NBSP}${unit}`
}

/** "12", "12,5" o "12.5" (hasta 2 decimales) → número. Cualquier otra cosa, o cero o menos → null. */
export function parseQuantity(text: string): number | null {
  const trimmed = text.trim()
  if (!/^\d+([.,]\d{1,2})?$/.test(trimmed)) return null
  const value = Number(trimmed.replace(',', '.'))
  return value > 0 && Number.isFinite(value) ? value : null
}

export function formatFileSize(bytes: number): string {
  if (bytes < 1024) return `${bytes}${NBSP}B`
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)}${NBSP}KB`
  return `${(bytes / (1024 * 1024)).toFixed(1).replace('.', ',')}${NBSP}MB`
}

export const EVIDENCE_MAX_BYTES = 10 * 1024 * 1024
export const EVIDENCE_TYPES = ['application/pdf', 'image/jpeg', 'image/png']

/** Provisional hasta que Core defina la carga de evidencia. null = válido. */
export function evidenceProblem(file: { type: string; size: number; name: string }): string | null {
  const okType = EVIDENCE_TYPES.includes(file.type) || /\.(pdf|jpe?g|png)$/i.test(file.name)
  if (!okType) return 'Solo se aceptan PDF, JPG o PNG.'
  if (file.size > EVIDENCE_MAX_BYTES) return 'El archivo pesa más de 10 MB.'
  return null
}
