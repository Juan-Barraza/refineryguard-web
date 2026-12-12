import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it } from 'vitest'
import { AppProviders } from '../../src/app/providers/AppProviders'
import { App } from '../../src/app/router/App'
import { purchaseOrdersDemo } from '../../src/features/purchase-orders/demo'
import { demoStore } from '../../src/features/recommendations/demo'
import { suppliersDemo } from '../../src/features/suppliers/demo'
import { MASTER_SUPPLIERS } from '../../src/features/suppliers/master'
import type { Role } from '../../src/shared/types/roles'

const nbsp = ' '

function renderAs(role: Role, path: string) {
  window.sessionStorage.setItem('ecostock.demo-role', role)
  window.history.pushState({}, '', path)
  return render(
    <AppProviders>
      <App />
    </AppProviders>,
  )
}

beforeEach(() => {
  window.sessionStorage.clear()
  demoStore.reset()
  purchaseOrdersDemo.reset()
})

describe('maestro y datos demo de proveedores', () => {
  it('todo proveedor del tablero de compras existe en el maestro, con su id', () => {
    const names = new Set(MASTER_SUPPLIERS.map((supplier) => supplier.name))
    const ids = new Set(MASTER_SUPPLIERS.map((supplier) => supplier.id))
    const items = purchaseOrdersDemo.board().columns.flatMap((column) => column.items)
    expect(items.length).toBe(34)
    for (const item of items) {
      expect(names.has(item.supplierName), item.supplierName).toBe(true)
      expect(ids.has(item.supplierId), item.id).toBe(true)
    }
  })

  it('hay 18 proveedores: resumen 18 / 84 % / +9 días / 11 de 18, ordenados por riesgo y luego OTIF', () => {
    const page = suppliersDemo.list(1, 6)
    expect(page.total).toBe(18)
    expect(page.summary).toEqual({ activeCount: 18, otifAvg: 0.84, leadTimeGapDays: 9, withAlternative: 11, total: 18 })
    expect(page.items.map((card) => card.name)).toEqual(['Bombas Andinas S.A.S.', 'Instrumentos SAS', 'Rodamientos del Caribe', 'Valvulería Andina', 'Filtración Industrial', 'Juntas & Sellos'])
    expect(page.items.map((card) => card.openOrders)).toEqual([3, 5, 4, 3, 3, 2])
    const all = [1, 2, 3].flatMap((p) => suppliersDemo.list(p, 6).items)
    const rank = { critical: 0, high: 1, medium: 2, low: 3 } as const
    for (let i = 1; i < all.length; i++) {
      const prev = all[i - 1]!
      const next = all[i]!
      expect(rank[prev.risk] <= rank[next.risk], `${prev.name} → ${next.name}`).toBe(true)
    }
    expect(new Set(all.map((card) => card.id)).size).toBe(18)
  })

  it('las OC abiertas de cada tarjeta son iguales a las filas de la Lista filtrada de /purchase-orders', async () => {
    const all = [1, 2, 3].flatMap((p) => suppliersDemo.list(p, 6).items)
    const board = purchaseOrdersDemo.board()
    const rows = board.columns.flatMap((column) => column.items)
    for (const card of all) expect(rows.filter((row) => row.supplierId === card.id).length, card.name).toBe(card.openOrders)
    // Y la pantalla lo confirma con la primera tarjeta.
    const user = userEvent.setup()
    renderAs('ADIN', '/suppliers')
    const bombas = (await screen.findByRole('heading', { level: 2, name: 'Bombas Andinas S.A.S.' })).closest('li')!
    const open = Number(within(bombas).getByText('OC abiertas').nextElementSibling!.textContent)
    await user.click(within(bombas).getByRole('link', { name: /Ver órdenes de Bombas/ }))
    const table = await screen.findByRole('table', { name: 'Órdenes de compra' })
    expect(within(table).getAllByRole('row').length - 1).toBe(open)
  })
})

describe('pantalla de proveedores (Figma 09)', () => {
  it('muestra el resumen y la tarjeta de Bombas Andinas con 64 %, 45 d, 58 d y sus materiales', async () => {
    renderAs('ADIN', '/suppliers')
    expect(await screen.findByRole('heading', { level: 1, name: 'Quién nos abastece y qué tan a tiempo' })).toBeInTheDocument()
    await screen.findByText('11 de 18')
    expect(screen.getByText('18', { selector: '.sup-summary__value' })).toBeInTheDocument()
    expect(screen.getByText(`84${nbsp}%`, { selector: '.sup-summary__value' })).toBeInTheDocument()
    expect(screen.getByText(`+9${nbsp}días`)).toBeInTheDocument()
    expect(screen.getByText('11 de 18')).toBeInTheDocument()

    const card = screen.getByRole('heading', { level: 2, name: 'Bombas Andinas S.A.S.' }).closest('li')!
    expect(within(card).getByText(`64${nbsp}%`)).toBeInTheDocument()
    expect(within(card).getByText(`45${nbsp}d`)).toBeInTheDocument()
    expect(within(card).getByText(`58${nbsp}d`)).toBeInTheDocument()
    expect(within(card).getByText('Crítico')).toBeInTheDocument()
    expect(within(card).getByRole('link', { name: 'MAT-021' })).toHaveAttribute('href', '/materials/MAT-021')
    expect(within(card).getByRole('link', { name: 'MAT-033' })).toHaveAttribute('href', '/materials/MAT-033')
    expect(within(card).getByText(/OTIF por mes/)).toBeInTheDocument()
  })

  it('la paginación usa ?page= y muestra 6 tarjetas por página', async () => {
    const user = userEvent.setup()
    renderAs('ADIN', '/suppliers')
    await screen.findByRole('heading', { level: 2, name: 'Bombas Andinas S.A.S.' })
    expect(screen.getAllByRole('listitem').filter((li) => li.classList.contains('sup-card'))).toHaveLength(6)
    await user.click(screen.getByRole('button', { name: 'Página 2' }))
    expect(window.location.search).toBe('?page=2')
    expect(screen.getByText('Mostrando 7–12 de 18')).toBeInTheDocument()
  })

  it('OTIF null → «N/A», sin minigráfica y con «Sin entregas en 6 meses» (peor caso)', async () => {
    demoStore.setDataset('worst')
    renderAs('ADIN', '/suppliers')
    const heading = await screen.findByRole('heading', { level: 2, name: /Corporación Internacional/ })
    const card = heading.closest('li')!
    expect(within(card).getByText('N/A', { selector: '.sup-card__otif-value' })).toBeInTheDocument()
    expect(within(card).getByText('Sin entregas en 6 meses')).toBeInTheDocument()
    expect(card.querySelector('svg')).toBeNull()
    expect(within(card).getAllByText('N/A').length).toBeGreaterThanOrEqual(3)
  })

  it('sin proveedores muestra el estado vacío', async () => {
    demoStore.setDataset('empty')
    renderAs('ADIN', '/suppliers')
    expect(await screen.findByText('Aún no hay proveedores homologados')).toBeInTheDocument()
  })

  it('la Lista filtrada muestra el chip de proveedor y se quita', async () => {
    const user = userEvent.setup()
    renderAs('ADIN', '/purchase-orders?view=list&supplier=PRV-010')
    const chip = await screen.findByText(/Proveedor:/)
    expect(chip.textContent).toContain('Bombas Andinas S.A.S.')
    await user.click(screen.getByRole('button', { name: /Quitar el filtro de proveedor/ }))
    expect(window.location.search).toBe('?view=list')
    expect(screen.queryByText(/Proveedor:/)).not.toBeInTheDocument()
  })
})
