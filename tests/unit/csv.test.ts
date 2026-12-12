import { describe, expect, it } from 'vitest'
import { csvFileName, csvText, toCsv } from '../../src/features/materials/csv'
import type { MaterialListItem } from '../../src/features/materials/types'

const base: MaterialListItem = {
  code: 'MAT-021', description: 'Sello mecánico bomba P-101', materialClass: 'B', unit: 'UND',
  stockOnHand: 0, inTransit: 3, position: 3, policy: { pp: 2, sm: 1 },
  suggestion: { action: 'EXPEDITE', quantity: null, planRef: null }, risk: 'critical',
}

describe('toCsv', () => {
  it('usa «;», BOM y fin de línea CRLF, con las tildes intactas', () => {
    const csv = toCsv([base])
    expect(csv.startsWith('\uFEFFCódigo;Descripción;')).toBe(true)
    expect(csv).toContain('MAT-021;Sello mecánico bomba P-101;B;UND;0;3;3;2;1;Acelerar;;;Crítico')
    expect(csv.endsWith('\r\n')).toBe(true)
  })

  it('escapa «;», comillas y saltos de línea', () => {
    expect(csvText('a;b')).toBe('"a;b"')
    expect(csvText('Válvula 4" "especial"')).toBe('"Válvula 4"" ""especial"""')
    expect(csvText('línea 1\nlínea 2')).toBe('"línea 1\nlínea 2"')
  })

  it('neutraliza las celdas que Excel leería como fórmula', () => {
    for (const evil of ['=HYPERLINK("http://x")', '+1+1', '-2+3', '@SUM(A1)']) {
      expect(csvText(evil).replace(/^"/, '').startsWith("'")).toBe(true)
    }
    const csv = toCsv([{ ...base, description: '=cmd|"/c calc"!A1' }])
    expect(csv).not.toMatch(/;=cmd/)
    expect(csv).toContain(`;"'=cmd|""/c calc""!A1";`)
  })

  it('en modo demo añade la columna Origen y el nombre del archivo lo marca', () => {
    const csv = toCsv([base], { demo: true })
    expect(csv.split('\r\n')[0]).toMatch(/;Origen$/)
    expect(csv.split('\r\n')[1]).toMatch(/;demo$/)
    expect(csvFileName(new Date(2026, 11, 11), true)).toBe('materiales-DEMO-2026-12-11.csv')
    expect(csvFileName(new Date(2026, 11, 11), false)).toBe('materiales-2026-12-11.csv')
  })

  it('deja vacío lo que no aplica (D/E) en vez de inventar un valor', () => {
    const row = toCsv([{ ...base, materialClass: 'D', policy: null, suggestion: { action: 'REVIEW_PLAN', quantity: null, planRef: 'D-2291' } }]).split('\r\n')[1]!
    expect(row).toContain(';3;;;Revisar plan;;D-2291;')
  })
})
