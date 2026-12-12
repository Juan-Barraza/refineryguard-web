import { describe, expect, it } from 'vitest'
import {
  addDays, endOfMonth, endOfWeek, isCivilDate, monthGrid, monthLabel, shiftMonth, shiftWeek, startOfWeek, weekDays, weekLabel, weekdayIndex,
} from '../../src/features/maintenance/calendar'

describe('calendario (fechas civiles)', () => {
  it('diciembre de 2026 empieza en martes y tiene 5 filas de 7', () => {
    expect(weekdayIndex('2026-12-01')).toBe(1)
    const grid = monthGrid('2026-12-11')
    expect(grid).toHaveLength(5)
    expect(grid.every((week) => week.length === 7)).toBe(true)
    expect(grid[0]![0]).toEqual({ iso: '2026-11-30', inMonth: false })
    expect(grid[0]![1]).toEqual({ iso: '2026-12-01', inMonth: true })
    expect(grid[4]![3]).toEqual({ iso: '2026-12-31', inMonth: true })
    expect(grid[4]![4]).toEqual({ iso: '2027-01-01', inMonth: false })
    expect(grid.flat().filter((cell) => cell.inMonth)).toHaveLength(31)
  })

  it('los meses que necesitan 6 filas o solo 4 se arman bien', () => {
    expect(monthGrid('2027-02-10')).toHaveLength(4) // febrero de 2027: de lunes a domingo exacto
    expect(monthGrid('2026-08-10')).toHaveLength(6) // agosto de 2026: domingo 1 y lunes 31
  })

  it('cambia de mes y de semana sin desfases ni días inexistentes', () => {
    expect(shiftMonth('2026-12-11', 1)).toBe('2027-01-11')
    expect(shiftMonth('2026-12-11', -1)).toBe('2026-11-11')
    expect(shiftMonth('2027-01-31', 1)).toBe('2027-02-28')
    expect(shiftMonth('2026-01-15', -1)).toBe('2025-12-15')
    expect(shiftWeek('2026-12-28', 1)).toBe('2027-01-04')
    expect(shiftWeek('2026-12-11', -1)).toBe('2026-12-04')
  })

  it('la semana va de lunes a domingo', () => {
    expect(startOfWeek('2026-12-11')).toBe('2026-12-07')
    expect(endOfWeek('2026-12-11')).toBe('2026-12-13')
    expect(weekDays('2026-12-13').map((cell) => cell.iso)).toEqual(['2026-12-07', '2026-12-08', '2026-12-09', '2026-12-10', '2026-12-11', '2026-12-12', '2026-12-13'])
    expect(weekLabel('2026-12-11')).toBe('7 – 13 dic 2026')
    expect(weekLabel('2026-12-29')).toBe('28 dic – 3 ene 2027')
  })

  it('etiquetas, límites y validación', () => {
    expect(monthLabel('2026-12-11')).toBe('Diciembre 2026')
    expect(endOfMonth('2028-02-10')).toBe('2028-02-29')
    expect(addDays('2026-12-31', 1)).toBe('2027-01-01')
    expect(isCivilDate('2026-02-30')).toBe(false)
    expect(isCivilDate('hoy')).toBe(false)
    expect(isCivilDate('2026-12-11')).toBe(true)
  })
})
