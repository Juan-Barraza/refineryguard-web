import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { AppProviders } from '../../src/app/providers/AppProviders'
import { App } from '../../src/app/router/App'
import { materialsDemo } from '../../src/features/materials/demo'
import { MASTER_MATERIALS } from '../../src/features/materials/master'
import { purchaseOrdersDemo } from '../../src/features/purchase-orders/demo'
import { DEMO_SUMMARY, demoStore } from '../../src/features/recommendations/demo'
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

beforeEach(() => {
  window.sessionStorage.clear()
  demoStore.reset()
  purchaseOrdersDemo.reset()
})

describe('datos demo de órdenes', () => {
  it('el tablero suma 34 órdenes: 5 / 8 / 14 / 7', () => {
    const board = purchaseOrdersDemo.board()
    expect(board.columns.map((c) => c.total)).toEqual([5, 8, 14, 7])
    expect(board.columns.map((c) => c.items.length)).toEqual([5, 8, 14, 7])
    const ids = board.columns.flatMap((c) => c.items.map((i) => i.id))
    expect(new Set(ids).size).toBe(34)
  })

  it('toda OC de la ficha de un material coincide en cantidad, unidad, fechas y estado con su orden', () => {
    const items = materialsDemo.listAll({ page: 1, pageSize: 1000, sort: 'code' })
    const seen = new Set<string>()
    let checked = 0
    for (const { code } of items) {
      for (const open of materialsDemo.get(code).openOrders.filter((o) => o.kind === 'PO')) {
        expect(seen.has(open.id), `${open.id} repetida`).toBe(false)
        seen.add(open.id)
        const order = purchaseOrdersDemo.get(open.id)
        expect(order.materialCode, open.id).toBe(code)
        expect([order.quantity, order.unit], open.id).toEqual([open.quantity, open.unit])
        if (open.promisedDate) expect(order.promisedDate, open.id).toBe(open.promisedDate)
        if (open.eta) expect(order.revisedEta ?? order.promisedDate, open.id).toBe(open.eta)
        if (open.issuedDate) expect(order.milestones[0]!.date, open.id).toBe(open.issuedDate)
        expect(order.status === 'LATE' ? 'LATE' : 'ON_TIME', open.id).toBe(open.status)
        checked += 1
      }
    }
    expect(checked).toBeGreaterThan(40)
    expect(MASTER_MATERIALS.filter((m) => m.inTransitRef).length).toBeGreaterThan(40)
  })

  it('el resumen de recomendaciones sigue en 18/6/9/4/63', () => {
    expect(demoStore.summary()).toEqual(DEMO_SUMMARY)
  })
})

describe('seguimiento OC-4471 (Figma 08)', () => {
  it('muestra la promesa del 10 dic, la ETA del 28 dic, +18 días y el hito vencido', async () => {
    renderAs('PROCUREMENT', '/purchase-orders/OC-4471')
    expect(await screen.findByRole('heading', { level: 1, name: /OC-4471 · Bombas Andinas S\.A\.S\./ })).toBeInTheDocument()
    expect(screen.getByText('10 dic 2026')).toBeInTheDocument()
    expect(screen.getByText('28 dic 2026')).toBeInTheDocument()
    expect(screen.getByText(/\+18\s+días/)).toBeInTheDocument()
    expect(screen.getByText('causa: retraso en fundición')).toBeInTheDocument()
    expect(screen.getByText(/Retrasada 18 días/)).toBeInTheDocument()
    const timeline = screen.getByRole('list', { name: 'Hitos de la orden' })
    expect(within(timeline).getAllByRole('listitem')).toHaveLength(6)
    expect(within(timeline).getByText('Vencido 25 nov')).toBeInTheDocument()
    expect(within(timeline).getByText('Est. 20 dic')).toBeInTheDocument()
    expect(within(timeline).getByText('ETA 28 dic')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'MAT-021' })).toHaveAttribute('href', '/materials/MAT-021')
  })

  it('la alerta de cobertura solo aparece si la orden trae `coverage`', async () => {
    renderAs('PROCUREMENT', '/purchase-orders/OC-4520')
    await screen.findByRole('heading', { level: 1, name: /OC-4520/ })
    expect(screen.queryByText(/sin cobertura/)).not.toBeInTheDocument()
    expect(screen.queryByRole('link', { name: /MAT-021/ })).toBeInTheDocument()
    // Una orden a tiempo: sin chip rojo y con «Sin ETA revisada».
    expect(screen.queryByText(/Retrasada \d+/)).not.toBeInTheDocument()
    expect(screen.getByText('Sin ETA revisada')).toBeInTheDocument()
    expect(screen.getByText('3 feb 2027')).toBeInTheDocument()
  })

  it('sin Aduana (orden nacional), la línea dibuja solo los hitos que llegan', async () => {
    renderAs('PROCUREMENT', '/purchase-orders/OC-4480')
    const timeline = await screen.findByRole('list', { name: 'Hitos de la orden' })
    expect(within(timeline).getAllByRole('listitem')).toHaveLength(5)
    expect(within(timeline).queryByText('Aduana')).not.toBeInTheDocument()
  })

  it('una orden inexistente muestra «No encontramos»', async () => {
    renderAs('PROCUREMENT', '/purchase-orders/OC-9999')
    expect(await screen.findByText('No encontramos OC-9999')).toBeInTheDocument()
  })

  it('peor caso: proveedor larguísimo, sin ETA revisada y sin Aduana', async () => {
    demoStore.setDataset('worst')
    renderAs('PROCUREMENT', '/purchase-orders/OC-4471')
    expect(await screen.findByRole('heading', { level: 1, name: /Corporación Internacional/ })).toBeInTheDocument()
    expect(screen.getByText('Sin ETA revisada')).toBeInTheDocument()
    expect(screen.getByText('10 dic 2026')).toBeInTheDocument()
    expect(screen.queryByText('Aduana')).not.toBeInTheDocument()
  })
})

describe('permisos y acciones de la orden', () => {
  const buttons = ['Registrar evidencia', 'Alternativa homologada', 'Gestionar entrega anticipada']

  it('PROCUREMENT y ADIN ven las tres acciones; Bodega, Auditoría e Ingeniería no ven botones', async () => {
    for (const role of ['PROCUREMENT', 'ADIN'] as const) {
      const { unmount } = renderAs(role, '/purchase-orders/OC-4471')
      await screen.findByRole('heading', { level: 1, name: /OC-4471/ })
      for (const name of buttons) expect(screen.getByRole('button', { name }), `${role} ${name}`).toBeInTheDocument()
      unmount()
      window.sessionStorage.clear()
    }
    for (const role of ['WAREHOUSE', 'AUDITOR', 'ENGINEERING'] as const) {
      const { unmount } = renderAs(role, '/purchase-orders/OC-4471')
      await screen.findByRole('heading', { level: 1, name: /OC-4471/ })
      expect(screen.getByText(/sin cobertura/), role).toBeInTheDocument()
      for (const name of buttons) expect(screen.queryByRole('button', { name }), `${role} ${name}`).not.toBeInTheDocument()
      unmount()
      window.sessionStorage.clear()
    }
  })

  it('registrar evidencia: motivo obligatorio, un solo envío y «Deshacer» en el toast', async () => {
    const user = userEvent.setup()
    const act = vi.spyOn(purchaseOrdersDemo, 'act')
    renderAs('PROCUREMENT', '/purchase-orders/OC-4471')
    await user.click(await screen.findByRole('button', { name: 'Registrar evidencia' }))
    const dialog = await screen.findByRole('dialog')
    const confirm = within(dialog).getByRole('button', { name: 'Registrar evidencia' })
    expect(confirm).toBeEnabled()
    await user.click(confirm)
    expect(await within(dialog).findByText('Describe la evidencia: queda en el registro.')).toBeInTheDocument()
    expect(act).not.toHaveBeenCalled()
    await user.type(within(dialog).getByLabelText('Evidencia (obligatoria)'), 'Correo del proveedor con la fecha de fundición')
    await user.dblClick(confirm)
    expect(await screen.findByText(/Evidencia registrada en OC-4471/, { selector: '.toast__message' })).toBeInTheDocument()
    expect(act).toHaveBeenCalledTimes(1)
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
    await user.click(screen.getByRole('button', { name: 'Deshacer' }))
    act.mockRestore()
  })

  it('la alternativa homologada avisa de la solicitud en curso y no crea otra', async () => {
    const user = userEvent.setup()
    renderAs('ADIN', '/purchase-orders/OC-4471')
    await user.click(await screen.findByRole('button', { name: 'Alternativa homologada' }))
    const dialog = await screen.findByRole('dialog')
    expect(within(dialog).getByText(/Ya hay una solicitud en curso/)).toBeInTheDocument()
    expect(within(dialog).getByText('SOL-1180')).toBeInTheDocument()
    expect(within(dialog).getByRole('button', { name: 'Solicitar alternativa' })).toBeDisabled()
  })
})

describe('tablero y lista', () => {
  it('/purchase-orders muestra solo el bloque por hito, con 2 tarjetas por columna y «Ver N más»', async () => {
    const user = userEvent.setup()
    renderAs('ADIN', '/purchase-orders')
    expect(await screen.findByRole('heading', { level: 1, name: 'Órdenes por hito' })).toBeInTheDocument()
    const column = await screen.findByRole('region', { name: /^En tránsito/ })
    expect(within(column).getAllByRole('link')).toHaveLength(2)
    await user.click(within(column).getByRole('button', { name: 'Ver 12 más' }))
    expect(within(column).getAllByRole('link')).toHaveLength(14)
    expect(screen.queryByText(/sin cobertura/)).not.toBeInTheDocument()
  })

  it('Tablero/Lista se refleja en ?view= y la lista abre con teclado', async () => {
    const user = userEvent.setup()
    renderAs('ADIN', '/purchase-orders')
    await screen.findByRole('region', { name: /^Emitida/ })
    await user.click(screen.getByRole('button', { name: 'Lista' }))
    await waitFor(() => expect(window.location.search).toContain('view=list'))
    const table = await screen.findByRole('table', { name: 'Órdenes de compra' })
    const rows = within(table).getAllByRole('row').slice(1)
    expect(rows).toHaveLength(10)
    rows[0]!.focus()
    await user.keyboard('{ArrowDown}')
    expect(rows[1]).toHaveFocus()
    await user.keyboard('{Enter}')
    await waitFor(() => expect(window.location.pathname).toMatch(/^\/purchase-orders\/OC-/))
    await user.click(await screen.findByRole('button', { name: 'Tablero' }))
    await waitFor(() => expect(window.location.search).not.toContain('view=list'))
  })

  it('abre en la lista si la URL trae ?view=list y resalta la orden abierta', async () => {
    renderAs('ADIN', '/purchase-orders/OC-4471?view=list')
    expect(await screen.findByRole('table', { name: 'Órdenes de compra' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Lista' })).toHaveAttribute('aria-pressed', 'true')
  })

  it('cada tarjeta enlaza a su detalle y la abierta queda resaltada', async () => {
    renderAs('ADIN', '/purchase-orders/OC-4471')
    const column = await screen.findByRole('region', { name: /^En fabricación/ })
    const current = within(column).getByRole('link', { name: /OC-4471/ })
    expect(current).toHaveAttribute('href', '/purchase-orders/OC-4471')
    expect(current).toHaveAttribute('aria-current', 'page')
  })

  it('tablero vacío: «No hay órdenes abiertas»; columna sin órdenes: «Sin órdenes en este hito»', async () => {
    demoStore.setDataset('empty')
    const { unmount } = renderAs('ADIN', '/purchase-orders')
    expect(await screen.findByText('No hay órdenes abiertas')).toBeInTheDocument()
    unmount()
    demoStore.setDataset('one')
    renderAs('ADIN', '/purchase-orders')
    expect((await screen.findAllByText('Sin órdenes en este hito')).length).toBe(3)
  })

  it('1.000 órdenes: contadores grandes y «Ver 246 más»', async () => {
    demoStore.setDataset('many')
    renderAs('ADIN', '/purchase-orders')
    const column = await screen.findByRole('region', { name: /^En fabricación/ })
    expect(within(column).getByRole('button', { name: 'Ver 246 más' })).toBeInTheDocument()
  })

  it('el código de material de la ficha enlaza a su seguimiento', async () => {
    renderAs('ADIN', '/materials/MAT-021')
    const link = await screen.findByRole('link', { name: 'OC-4471' })
    expect(link).toHaveAttribute('href', '/purchase-orders/OC-4471')
  })
})
