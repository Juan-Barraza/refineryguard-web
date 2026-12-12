/**
 * Rejilla del calendario con fechas civiles ISO ("2026-12-11"), sin zona horaria ni `Date` local:
 * toda la aritmética pasa por UTC para que el día no se corra. Semana de lunes a domingo.
 */

const MONTH_NAMES = ['Enero', 'Febrero', 'Marzo', 'Abril', 'Mayo', 'Junio', 'Julio', 'Agosto', 'Septiembre', 'Octubre', 'Noviembre', 'Diciembre']
export const WEEKDAYS_SHORT = ['Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb', 'Dom'] as const

const DAY_MS = 86_400_000

function pad(n: number): string {
  return String(n).padStart(2, '0')
}

function toUtc(iso: string): number {
  const [y, m, d] = iso.split('-').map(Number) as [number, number, number]
  return Date.UTC(y, m - 1, d)
}

function fromUtc(ms: number): string {
  const date = new Date(ms)
  return `${date.getUTCFullYear()}-${pad(date.getUTCMonth() + 1)}-${pad(date.getUTCDate())}`
}

export function isCivilDate(value: string | null | undefined): value is string {
  if (!value || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false
  return fromUtc(toUtc(value)) === value
}

export function addDays(iso: string, days: number): string {
  return fromUtc(toUtc(iso) + days * DAY_MS)
}

/** Posición del día en la semana: lunes = 0 … domingo = 6. */
export function weekdayIndex(iso: string): number {
  return (new Date(toUtc(iso)).getUTCDay() + 6) % 7
}

export function startOfMonth(iso: string): string {
  return `${iso.slice(0, 7)}-01`
}

export function endOfMonth(iso: string): string {
  const [y, m] = iso.split('-').map(Number) as [number, number]
  return fromUtc(Date.UTC(y, m, 0))
}

/** Mismo día del mes anterior o siguiente; si no existe, el último del mes (31 ene → 28 feb). */
export function shiftMonth(iso: string, delta: number): string {
  const [y, m, d] = iso.split('-').map(Number) as [number, number, number]
  const target = new Date(Date.UTC(y, m - 1 + delta, 1))
  const first = `${target.getUTCFullYear()}-${pad(target.getUTCMonth() + 1)}-01`
  const last = Number(endOfMonth(first).slice(8))
  return `${first.slice(0, 8)}${pad(Math.min(d, last))}`
}

export function shiftWeek(iso: string, delta: number): string {
  return addDays(iso, delta * 7)
}

export function startOfWeek(iso: string): string {
  return addDays(iso, -weekdayIndex(iso))
}

export function endOfWeek(iso: string): string {
  return addDays(startOfWeek(iso), 6)
}

export interface GridCell {
  iso: string
  /** false = celda de relleno (día de otro mes), sin eventos. */
  inMonth: boolean
}

/** Semanas completas (de 7 celdas) que cubren el mes del `iso`. */
export function monthGrid(iso: string): GridCell[][] {
  const first = startOfMonth(iso)
  const last = endOfMonth(iso)
  const start = startOfWeek(first)
  const end = endOfWeek(last)
  const weeks: GridCell[][] = []
  for (let cursor = start; cursor <= end; cursor = addDays(cursor, 7)) {
    weeks.push(Array.from({ length: 7 }, (_, i) => {
      const day = addDays(cursor, i)
      return { iso: day, inMonth: day >= first && day <= last }
    }))
  }
  return weeks
}

export function weekDays(iso: string): GridCell[] {
  const start = startOfWeek(iso)
  return Array.from({ length: 7 }, (_, i) => ({ iso: addDays(start, i), inMonth: true }))
}

/** "2026-12-11" → "Diciembre 2026". */
export function monthLabel(iso: string): string {
  return `${MONTH_NAMES[Number(iso.slice(5, 7)) - 1]} ${iso.slice(0, 4)}`
}

/** "2026-12-07" → "7 – 13 dic 2026" (semana que cruza de mes: "28 dic – 3 ene 2027"). */
export function weekLabel(iso: string): string {
  const start = startOfWeek(iso)
  const end = endOfWeek(iso)
  const short = (value: string) => MONTH_NAMES[Number(value.slice(5, 7)) - 1]!.slice(0, 3).toLowerCase()
  const sameMonth = start.slice(0, 7) === end.slice(0, 7)
  return sameMonth
    ? `${Number(start.slice(8))} – ${Number(end.slice(8))} ${short(end)} ${end.slice(0, 4)}`
    : `${Number(start.slice(8))} ${short(start)} – ${Number(end.slice(8))} ${short(end)} ${end.slice(0, 4)}`
}
