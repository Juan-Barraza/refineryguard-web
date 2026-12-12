const MONTHS_SHORT = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic']
const TIME_ZONE = 'America/Bogota'
const NBSP = ' '

const integer = new Intl.NumberFormat('es-CO', {
  maximumFractionDigits: 0,
  useGrouping: 'always',
} as unknown as Intl.NumberFormatOptions)

const oneDecimal = new Intl.NumberFormat('es-CO', { maximumFractionDigits: 1 })

/** 48_230_000_000 → "$48.230 M". Valores en COP completos; se muestran en millones. */
export function formatCopMillions(cop: number): string {
  return `$${integer.format(Math.round(cop / 1_000_000))}${NBSP}M`
}

/** Fracción de la API (0.91) → "91 %". Se multiplica por 100 una sola vez. null → "N/A". */
export function formatPercent(fraction: number | null | undefined): string {
  if (fraction == null) return 'N/A'
  return `${oneDecimal.format(fraction * 100)}${NBSP}%`
}

/** Variación con signo: -0.032 → "−3,2 %". */
export function formatSignedPercent(fraction: number): string {
  const value = fraction * 100
  const sign = value > 0 ? '+' : value < 0 ? '−' : ''
  return `${sign}${oneDecimal.format(Math.abs(value))}${NBSP}%`
}

export function formatInteger(value: number): string {
  return integer.format(value)
}

/** Fecha civil ISO ("2026-12-13") → "13 dic", sin pasar por Date para evitar desfases de zona horaria. */
export function formatCivilDate(iso: string | null | undefined): string {
  if (!iso) return '—'
  const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(iso)
  if (!match) return '—'
  return `${Number(match[3])} ${MONTHS_SHORT[Number(match[2]) - 1]}`
}

/** Fecha civil ISO ("2026-12-11") → "11 dic 2026". */
export function formatCivilDateFull(iso: string | null | undefined): string {
  if (!iso) return '—'
  const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(iso)
  if (!match) return '—'
  return `${Number(match[3])} ${MONTHS_SHORT[Number(match[2]) - 1]} ${match[1]}`
}

/** Cantidad con unidad ("3 UND"). null = Core no tiene evidencia: nunca se inventa un valor. */
export function formatQuantity(value: number | null | undefined, unit: string): string {
  if (value == null) return 'Sin evidencia'
  return `${integer.format(value)}${NBSP}${unit}`
}

/** Periodo "2026-11" → "noviembre". */
export function formatMonthName(period: string): string {
  const match = /^(\d{4})-(\d{2})/.exec(period)
  if (!match) return period
  return new Intl.DateTimeFormat('es-CO', { month: 'long', timeZone: 'UTC' }).format(
    new Date(Date.UTC(Number(match[1]), Number(match[2]) - 1, 1)),
  )
}

function bogotaParts(timestamp: string) {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: TIME_ZONE,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  }).formatToParts(new Date(timestamp))
  const get = (type: string) => parts.find((part) => part.type === type)?.value ?? ''
  return { year: get('year'), month: get('month'), day: get('day'), hour: get('hour'), minute: get('minute') }
}

/** Timestamp → fecha civil en Bogotá ("2026-12-11"). */
export function bogotaCivilDate(timestamp: string): string {
  const { year, month, day } = bogotaParts(timestamp)
  return `${year}-${month}-${day}`
}

/** Timestamp → "11 dic · 06:00" en hora de Bogotá. */
export function formatBogotaDateTime(timestamp: string): string {
  const { month, day, hour, minute } = bogotaParts(timestamp)
  return `${Number(day)} ${MONTHS_SHORT[Number(month) - 1]} · ${hour}:${minute}`
}

/** Timestamp → "06:00" en hora de Bogotá. */
export function formatBogotaTime(timestamp: string): string {
  const { hour, minute } = bogotaParts(timestamp)
  return `${hour}:${minute}`
}

/** Timestamp → "11 dic, 10:32 a. m." en hora de Bogotá, para constancias. */
export function formatBogotaDateTime12h(timestamp: string): string {
  const { month, day, hour, minute } = bogotaParts(timestamp)
  const h = Number(hour)
  const suffix = h >= 12 ? 'p. m.' : 'a. m.'
  const h12 = h % 12 === 0 ? 12 : h % 12
  return `${Number(day)} ${MONTHS_SHORT[Number(month) - 1]}, ${h12}:${minute}${NBSP}${suffix}`
}

export function pluralize(count: number, singular: string, plural: string): string {
  return count === 1 ? singular : plural
}

/** "Ana Ríos" → "A. Ríos"; "M. Gómez" se queda igual. Para mostrar a la persona en el flujo. */
export function shortName(name: string): string {
  const parts = name.trim().split(/\s+/)
  if (parts.length < 2) return name
  const [first, ...rest] = parts
  return first!.endsWith('.') ? name : `${first![0]!.toUpperCase()}. ${rest.join(' ')}`
}

/** Hora corta para constancias: "11 dic 06:02". */
export function formatBogotaStamp(timestamp: string): string {
  return formatBogotaDateTime(timestamp).replace(' · ', ' ')
}

/** Consumo medio: 1.4 → "1,4 UND/mes". null → "Sin evidencia". */
export function formatMonthlyRate(value: number | null | undefined, unit: string): string {
  if (value == null) return 'Sin evidencia'
  return `${oneDecimal.format(value)}${NBSP}${unit}/mes`
}

/** Plazo en días: 58 → "58 días". null → "Sin evidencia". */
export function formatDays(days: number | null | undefined): string {
  if (days == null) return 'Sin evidencia'
  return `${integer.format(days)}${NBSP}${days === 1 ? 'día' : 'días'}`
}

/** Periodo mensual "2025-01" → "ene 25" (eje del gráfico). */
export function formatMonthTick(period: string): string {
  const match = /^(\d{4})-(\d{2})/.exec(period)
  if (!match) return period
  return `${MONTHS_SHORT[Number(match[2]) - 1]} ${match[1]!.slice(2)}`
}

/** Cifra con un decimal solo si hace falta: 1.5 → "1,5"; 3 → "3". */
export function formatDecimal(value: number): string {
  return oneDecimal.format(value)
}

const MINUS = '−'

/** Diferencia en puntos porcentuales: 0.05 → "+5 pp"; -0.032 → "−3,2 pp". null → "—". Viene del DTO, no se resta aquí. */
export function formatPp(fraction: number | null | undefined): string {
  if (fraction == null) return '—'
  const value = fraction * 100
  const sign = value > 0 ? '+' : value < 0 ? MINUS : ''
  return `${sign}${oneDecimal.format(Math.abs(value))}${NBSP}pp`
}

/** Entero con signo y menos real: -8 → "−8"; 5 → "+5"; 0 → "0". null → "—". */
export function formatSignedInteger(value: number | null | undefined): string {
  if (value == null) return '—'
  const sign = value > 0 ? '+' : value < 0 ? MINUS : ''
  return `${sign}${integer.format(Math.abs(value))}`
}

/** COP con signo en millones: 3_640_000_000 → "+$3.640 M"; -1_430_000_000 → "−$1.430 M". null → "—". */
export function formatSignedCopMillions(cop: number | null | undefined): string {
  if (cop == null) return '—'
  const millions = Math.round(cop / 1_000_000)
  const sign = millions > 0 ? '+' : millions < 0 ? MINUS : ''
  return `${sign}$${integer.format(Math.abs(millions))}${NBSP}M`
}

/** COP en millones que acepta null: null → "N/A". */
export function formatCopMillionsOrNA(cop: number | null | undefined): string {
  return cop == null ? 'N/A' : formatCopMillions(cop)
}

/** Cifra entera que acepta null: null → "N/A". */
export function formatIntegerOrNA(value: number | null | undefined): string {
  return value == null ? 'N/A' : integer.format(value)
}

/** Plazo corto en días: 45 → "45 d". null → "N/A". */
export function formatDaysShort(days: number | null | undefined): string {
  return days == null ? 'N/A' : `${integer.format(days)}${NBSP}d`
}

/** Días con signo: 9 → "+9 días"; -2 → "−2 días"; 1 → "+1 día". null → "N/A". Viene del DTO, no se resta aquí. */
export function formatSignedDays(days: number | null | undefined): string {
  if (days == null) return 'N/A'
  const sign = days > 0 ? '+' : days < 0 ? MINUS : ''
  const abs = Math.abs(days)
  return `${sign}${integer.format(abs)}${NBSP}${abs === 1 ? 'día' : 'días'}`
}

/** Cantidad con signo real y unidad: (-1, "UND") → "−1 UND"; (120, "M") → "+120 M". El signo lo envía Core. */
export function formatSignedQuantity(value: number, unit: string): string {
  const sign = value > 0 ? '+' : value < 0 ? MINUS : ''
  return `${sign}${integer.format(Math.abs(value))}${NBSP}${unit}`
}

/** Timestamp → "11 dic 2026 · 10:42" en hora de Bogotá, para tablas de movimientos. */
export function formatBogotaDateTimeFull(timestamp: string): string {
  const { year, month, day, hour, minute } = bogotaParts(timestamp)
  return `${Number(day)} ${MONTHS_SHORT[Number(month) - 1]} ${year} · ${hour}:${minute}`
}
