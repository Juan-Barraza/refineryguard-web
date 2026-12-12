import { describe, expect, it } from 'vitest'
import {
  bogotaCivilDate,
  formatBogotaDateTime,
  formatBogotaDateTime12h,
  formatCivilDate,
  formatCivilDateFull,
  formatMonthlyRate,
  formatQuantity,
  shortName,
  formatCopMillions,
  formatMonthName,
  formatPercent,
  formatSignedPercent,
  formatPp,
  formatSignedInteger,
  formatSignedCopMillions,
  formatCopMillionsOrNA,
  formatIntegerOrNA,
  formatDaysShort,
  formatSignedDays,
  formatSignedQuantity,
  formatBogotaDateTimeFull,
} from '../../src/shared/formatters'

const nbsp = ' '

describe('formatters', () => {
  it('muestra COP en millones', () => {
    expect(formatCopMillions(48_230_000_000)).toBe(`$48.230${nbsp}M`)
    expect(formatCopMillions(6_120_000_000)).toBe(`$6.120${nbsp}M`)
  })

  it('convierte fracciones a porcentaje una sola vez y null a N/A', () => {
    expect(formatPercent(0.91)).toBe(`91${nbsp}%`)
    expect(formatPercent(0.86)).toBe(`86${nbsp}%`)
    expect(formatPercent(null)).toBe('N/A')
    expect(formatPercent(0)).toBe(`0${nbsp}%`)
  })

  it('formatea variaciones con signo', () => {
    expect(formatSignedPercent(-0.032)).toBe(`−3,2${nbsp}%`)
    expect(formatSignedPercent(0.05)).toBe(`+5${nbsp}%`)
  })

  it('formatea fechas civiles sin desfase de zona horaria', () => {
    expect(formatCivilDate('2026-12-13')).toBe('13 dic')
    expect(formatCivilDate('2026-01-01')).toBe('1 ene')
    expect(formatCivilDate(null)).toBe('—')
  })

  it('usa la hora de Bogotá para timestamps', () => {
    expect(formatBogotaDateTime('2026-12-11T06:00:00-05:00')).toBe('11 dic · 06:00')
    expect(bogotaCivilDate('2026-12-12T03:00:00Z')).toBe('2026-12-11')
  })

  it('nombra el mes de un periodo', () => {
    expect(formatMonthName('2026-11')).toBe('noviembre')
  })

  it('formatea la fecha civil completa', () => {
    expect(formatCivilDateFull('2026-12-11')).toBe('11 dic 2026')
    expect(formatCivilDateFull(null)).toBe('—')
  })

  it('muestra cantidades con unidad y «Sin evidencia» cuando es null', () => {
    expect(formatQuantity(3, 'UND')).toBe(`3${nbsp}UND`)
    expect(formatQuantity(0, 'UND')).toBe(`0${nbsp}UND`)
    expect(formatQuantity(null, 'UND')).toBe('Sin evidencia')
    expect(formatMonthlyRate(1.4, 'UND')).toBe(`1,4${nbsp}UND/mes`)
    expect(formatMonthlyRate(null, 'UND')).toBe('Sin evidencia')
  })

  it('formatea constancias en hora de Bogotá a 12 h', () => {
    expect(formatBogotaDateTime12h('2026-12-11T10:32:00-05:00')).toBe(`11 dic, 10:32${nbsp}a. m.`)
    expect(formatBogotaDateTime12h('2026-12-11T20:04:00-05:00')).toBe(`11 dic, 8:04${nbsp}p. m.`)
  })

  it('abrevia nombres de personas', () => {
    expect(shortName('Ana Ríos')).toBe('A. Ríos')
    expect(shortName('M. Gómez')).toBe('M. Gómez')
  })
})

import { formatDays, formatMonthTick } from '../../src/shared/formatters'

describe('formateadores de materiales', () => {
  it('formatDays: singular, plural y sin evidencia', () => {
    expect(formatDays(58)).toBe(`58${nbsp}días`)
    expect(formatDays(1)).toBe(`1${nbsp}día`)
    expect(formatDays(null)).toBe('Sin evidencia')
  })

  it('formatMonthTick: «2025-01» → «ene 25»', () => {
    expect(formatMonthTick('2025-01')).toBe('ene 25')
    expect(formatMonthTick('2027-07')).toBe('jul 27')
  })
})

describe('formatters de simulaciones y órdenes', () => {
  it('diferencias con signo y menos real', () => {
    expect(formatPp(0.05)).toBe(`+5${nbsp}pp`)
    expect(formatPp(-0.032)).toBe(`−3,2${nbsp}pp`)
    expect(formatPp(null)).toBe('—')
    expect(formatSignedInteger(-8)).toBe('−8')
    expect(formatSignedInteger(0)).toBe('0')
    expect(formatSignedInteger(null)).toBe('—')
    expect(formatSignedCopMillions(3_640_000_000)).toBe(`+$3.640${nbsp}M`)
    expect(formatSignedCopMillions(-1_430_000_000)).toBe(`−$1.430${nbsp}M`)
    expect(formatCopMillionsOrNA(null)).toBe('N/A')
    expect(formatIntegerOrNA(null)).toBe('N/A')
  })
})

describe('formatters de proveedores, planes y movimientos', () => {
  it('plazos cortos y con signo; null → N/A', () => {
    expect(formatDaysShort(45)).toBe('45\u00a0d')
    expect(formatDaysShort(null)).toBe('N/A')
    expect(formatSignedDays(9)).toBe('+9\u00a0días')
    expect(formatSignedDays(1)).toBe('+1\u00a0día')
    expect(formatSignedDays(-2)).toBe('−2\u00a0días')
    expect(formatSignedDays(null)).toBe('N/A')
  })

  it('cantidad con signo real y unidad', () => {
    expect(formatSignedQuantity(-1, 'UND')).toBe('−1\u00a0UND')
    expect(formatSignedQuantity(120, 'M')).toBe('+120\u00a0M')
  })

  it('fecha y hora completas en hora de Bogotá', () => {
    expect(formatBogotaDateTimeFull('2026-12-11T10:42:00-05:00')).toBe('11 dic 2026 · 10:42')
    expect(formatBogotaDateTimeFull('2026-12-12T03:05:00Z')).toBe('11 dic 2026 · 22:05')
  })
})
