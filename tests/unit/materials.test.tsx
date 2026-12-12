import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { AppProviders } from '../../src/app/providers/AppProviders'
import { App } from '../../src/app/router/App'
import { materialsDemo } from '../../src/features/materials/demo'
import { MASTER_MATERIALS } from '../../src/features/materials/master'
import { demoStore } from '../../src/features/recommendations/demo'
import { DEMO_SUMMARY } from '../../src/features/recommendations/demo'
import type { Role } from '../../src/shared/types/roles'

function renderAs(role: Role, path: string) {
  window.sessionStorage.setItem('ecostock.demo-role', role)
  window.history.pushState({}, '', path)
  return render(
    <AppProviders>
      <App />
    </AppProviders>,
  )
}

function readBlob(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => resolve(String(reader.result))
    reader.onerror = () => reject(reader.error)
    reader.readAsText(blob)
  })
}

const query = { page: 1, pageSize: 1000, sort: 'risk' as const }

beforeEach(() => {
  window.sessionStorage.clear()
  demoStore.reset()
})

describe('datos demo del catálogo', () => {
  it('hay 100 materiales y cada recomendación demo coincide con el maestro (descripción, clase y unidad)', () => {
    expect(MASTER_MATERIALS).toHaveLength(100)
    expect(new Set(MASTER_MATERIALS.map((m) => m.code)).size).toBe(100)
    for (const rec of demoStore.all()) {
      const material = MASTER_MATERIALS.find((m) => m.code === rec.materialCode)
      expect(material, rec.id).toBeDefined()
      expect([rec.description, rec.materialClass, rec.unit]).toEqual([material!.description, material!.materialClass, material!.unit])
    }
    expect(materialsDemo.list(query).total).toBe(100)
  })

  it('el resumen de recomendaciones sigue en 18/6/9/4/63', () => {
    expect(demoStore.summary()).toEqual(DEMO_SUMMARY)
    expect(Object.values(DEMO_SUMMARY)).toEqual([18, 6, 9, 4, 63])
  })

  it('ordena por riesgo y desempata con B > A > C > D > E', () => {
    const items = materialsDemo.list(query).items
    const rank = { critical: 0, high: 1, medium: 2, low: 3 }
    const order = { B: 0, A: 1, C: 2, D: 3, E: 4 }
    for (let i = 1; i < items.length; i++) {
      const [a, b] = [items[i - 1]!, items[i]!]
      expect(rank[a.risk]).toBeLessThanOrEqual(rank[b.risk])
      if (a.risk === b.risk) expect(order[a.materialClass]).toBeLessThanOrEqual(order[b.materialClass])
    }
    expect(items[0]!.code).toBe('MAT-021')
  })

  it('los casos del brief: MAT-021 por separado, MAT-005 con PP=SM=1 y MAT-140 clase D', () => {
    const find = (code: string) => materialsDemo.list({ ...query, q: code }).items.find((i) => i.code === code)!
    expect(find('MAT-021')).toMatchObject({ stockOnHand: 0, inTransit: 3, position: 3 })
    expect(find('MAT-005')).toMatchObject({ stockOnHand: 1, policy: { pp: 1, sm: 1 }, suggestion: { quantity: 0 }, risk: 'low' })
    expect(find('MAT-140')).toMatchObject({ materialClass: 'D', policy: null, suggestion: { planRef: 'D-2291' } })
  })
})

describe('lista de materiales', () => {
  it('muestra 10 filas, el total en el título y «Mostrando 1–10 de 100»', async () => {
    renderAs('ADIN', '/materials')
    const table = await screen.findByRole('table', { name: 'Materiales' })
    expect(within(table).getAllByRole('row')).toHaveLength(11) // encabezado + 10
    expect(screen.getByRole('heading', { level: 1, name: '100 materiales críticos' })).toBeInTheDocument()
    expect(screen.getByText('Mostrando 1–10 de 100')).toBeInTheDocument()
  })

  it('MAT-021: stock 0, tránsito 3 y posición 3 van en celdas separadas', async () => {
    renderAs('ADIN', '/materials')
    const row = (await screen.findByText('MAT-021')).closest('tr')!
    const cells = within(row).getAllByRole('cell')
    expect(cells[3]).toHaveTextContent(/^0\s*agotado$/)
    expect(cells[4]).toHaveTextContent(/^3$/)
    expect(cells[5]).toHaveTextContent(/^3$/)
    expect(cells[7]).toHaveTextContent('— acelerar')
  })

  it('MAT-005: PP=SM=1 y compra sugerida 0', async () => {
    const user = userEvent.setup()
    renderAs('ADIN', '/materials?q=MAT-005')
    const row = (await screen.findByText('MAT-005')).closest('tr')!
    const cells = within(row).getAllByRole('cell')
    expect(cells[6]).toHaveTextContent('1 / 1')
    expect(cells[7]).toHaveTextContent(/^0$/)
    expect(user).toBeDefined()
  })

  it('clase D muestra «N/A (D/E)» y el plan', async () => {
    renderAs('ADIN', '/materials?class=D')
    const row = (await screen.findByText('MAT-140')).closest('tr')!
    const cells = within(row).getAllByRole('cell')
    expect(cells[6]).toHaveTextContent('N/A (D/E)')
    expect(cells[7]).toHaveTextContent('Plan D-2291')
  })

  it('el filtro de clase y el orden quedan en la URL', async () => {
    const user = userEvent.setup()
    renderAs('ADIN', '/materials')
    await screen.findByRole('table', { name: 'Materiales' })
    await user.click(screen.getByRole('button', { name: 'B' }))
    await waitFor(() => expect(window.location.search).toContain('class=B'))
    await user.selectOptions(screen.getByRole('combobox'), 'code')
    await waitFor(() => expect(window.location.search).toContain('sort=code'))
    expect(window.location.search).not.toContain('page=')
  })

  it('↓ mueve el foco entre filas y Enter abre el material', async () => {
    const user = userEvent.setup()
    renderAs('ADIN', '/materials?sort=code')
    const table = await screen.findByRole('table', { name: 'Materiales' })
    const rows = within(table).getAllByRole('row').slice(1)
    rows[0]!.focus()
    await user.keyboard('{ArrowDown}')
    expect(rows[1]).toHaveFocus()
    await user.keyboard('{Enter}')
    await waitFor(() => expect(window.location.pathname).toBe('/materials/MAT-002'))
  })

  it('una búsqueda sin coincidencias muestra el estado de filtrado con «Limpiar filtros»', async () => {
    const user = userEvent.setup()
    renderAs('ADIN', '/materials?q=zzzz')
    expect(await screen.findByText('No hay materiales con estos filtros')).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Limpiar filtros' }))
    expect(await screen.findByRole('table', { name: 'Materiales' })).toBeInTheDocument()
  })

  it('los filtros viajan al abrir un material y «Materiales» vuelve con ellos', async () => {
    const user = userEvent.setup()
    renderAs('ADIN', '/materials?class=B')
    const row = (await screen.findByText('MAT-021')).closest('tr')!
    await user.click(row)
    await screen.findByRole('heading', { level: 1, name: 'Sello mecánico bomba P-101' })
    expect(window.location.pathname).toBe('/materials/MAT-021')
    await user.click(within(screen.getByRole('navigation', { name: 'Ruta' })).getByRole('link', { name: 'Materiales' }))
    await waitFor(() => expect(window.location.search).toBe('?class=B'))
  })

  it('Exportar CSV baja todo lo filtrado, no solo la página', async () => {
    const user = userEvent.setup()
    const blobs: Blob[] = []
    URL.createObjectURL = vi.fn((blob: Blob) => { blobs.push(blob); return 'blob:demo' })
    URL.revokeObjectURL = vi.fn()
    const click = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {})
    renderAs('ADIN', '/materials?class=B')
    await screen.findByRole('table', { name: 'Materiales' })
    await user.click(screen.getByRole('button', { name: 'Exportar CSV' }))
    await waitFor(() => expect(click).toHaveBeenCalledTimes(1))
    const text = await readBlob(blobs[0]!)
    const expected = materialsDemo.listAll({ ...query, materialClass: 'B' }).length
    expect(expected).toBeGreaterThan(10)
    expect(text.trim().split('\r\n')).toHaveLength(expected + 1)
    click.mockRestore()
  })
})

describe('detalle de material', () => {
  it('MAT-021 muestra los tres valores, la política y la recomendación activa que enlaza a REC-0142', async () => {
    renderAs('ADIN', '/materials/MAT-021')
    await screen.findByRole('heading', { level: 1, name: 'Sello mecánico bomba P-101' })
    const position = screen.getByRole('region', { name: 'Posición de inventario' })
    expect(position).toHaveTextContent(/Stock físico 0.*en tránsito 3.*posición 3/)
    expect(position).toHaveTextContent('Punto de pedido')
    expect(position).toHaveTextContent('2→3')
    expect(screen.getByText(/Agotado en bodega desde 2 dic/)).toBeInTheDocument()
    expect(screen.getByText(/OC-4471 · ETA revisada 28 dic/)).toBeInTheDocument()
    const link = screen.getByRole('link', { name: /Recomendación activa: Acelerar → REC-0142/ })
    expect(link).toHaveAttribute('href', '/recommendations/REC-0142')
    expect(screen.getByText('45 días')).toBeInTheDocument()
    expect(screen.getByText('Retrasada')).toBeInTheDocument()
    expect(screen.getByText('Por aprobar')).toBeInTheDocument()
  })

  it('la recomendación enlaza de vuelta al material', async () => {
    renderAs('ADIN', '/recommendations/REC-0142')
    const link = await screen.findByRole('link', { name: 'MAT-021' })
    expect(link).toHaveAttribute('href', '/materials/MAT-021')
  })

  it('un código inexistente → «No encontramos» y vuelta al catálogo', async () => {
    renderAs('ADIN', '/materials/MAT-999999')
    expect(await screen.findByRole('heading', { name: 'No encontramos MAT-999999' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Volver al catálogo' })).toBeInTheDocument()
  })

  it('clase D: la política dice «No aplica (D/E)» y no hay flechas', async () => {
    renderAs('ADIN', '/materials/MAT-140')
    await screen.findByRole('heading', { level: 1, name: 'Filtro coalescedor F-310' })
    expect(screen.getByText('No aplica (D/E)')).toBeInTheDocument()
    expect(screen.queryByText('Punto de pedido')).not.toBeInTheDocument()
  })

  it('material sin historia → estado vacío en el gráfico y sin plazos ni órdenes', async () => {
    demoStore.setDataset('worst')
    renderAs('ADIN', '/materials/MAT-100302')
    expect(await screen.findByRole('heading', { name: 'Sin historia de consumo' })).toBeInTheDocument()
    expect(screen.getByText('Sin entregas registradas')).toBeInTheDocument()
    expect(screen.getByText('Sin órdenes abiertas')).toBeInTheDocument()
    expect(screen.queryByText(/Ir a seguimiento/)).not.toBeInTheDocument()
    expect(screen.queryByText(/Recomendación activa/)).not.toBeInTheDocument()
  })

  it('demanda cero → hay historia pero el pronóstico dice N/A', async () => {
    demoStore.setDataset('worst')
    renderAs('ADIN', '/materials/MAT-100303')
    expect(await screen.findByText(/Pronóstico no disponible: N\/A/)).toBeInTheDocument()
  })

  it('sin recomendación activa no aparece el chip', async () => {
    renderAs('AUDITOR', '/materials/MAT-005')
    await screen.findByRole('heading', { level: 1, name: 'Empaquetadura espiral 6"' })
    expect(screen.queryByText(/Recomendación activa/)).not.toBeInTheDocument()
  })
})
