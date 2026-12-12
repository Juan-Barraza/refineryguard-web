import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { AppProviders } from '../../src/app/providers/AppProviders'
import { App } from '../../src/app/router/App'
import { materialsDemo } from '../../src/features/materials/demo'
import { procurementDemo } from '../../src/features/procurement/demo'
import { formatMovementNumber, parseQuantity } from '../../src/features/procurement/format'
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
  procurementDemo.reset()
})

const receipt = { type: 'RECEIPT', materialCode: 'MAT-090', purchaseOrderId: 'OC-4350', quantity: 12, note: '' } as const

describe('datos demo de abastecimiento', () => {
  it('la vista previa de MAT-090 + OC-4350 + 12 dice 6 → 18, tránsito 0 = 0, posición 6 → 18 y cierra OC-4350', () => {
    const preview = procurementDemo.preview(receipt)
    expect(preview.unit).toBe('JGO')
    expect(preview.location).toBe('Bodega 2')
    expect(preview.before).toEqual({ onHand: 6, inTransit: 0, position: 6 })
    expect(preview.after).toEqual({ onHand: 18, inTransit: 0, position: 18 })
    expect(preview.closes).toEqual({ purchaseOrderId: 'OC-4350', recommendation: null })
    expect(preview.warnings).toEqual([])
  })

  it('los cuatro movimientos del diseño van primero, con el saldo igual al stock del catálogo', () => {
    const { items, total } = procurementDemo.list(1, 10)
    expect(total).toBe(30)
    expect(items.slice(0, 4).map((m) => [m.materialCode, m.quantity, m.balanceAfter, m.document.ref, m.recordedBy])).toEqual([
      ['MAT-005', -1, 1, 'OT-55990', 'C. Mena'],
      ['MAT-155', 120, 120, 'OC-4361', 'C. Mena'],
      ['MAT-061', -1, 4, 'OT-55941', 'D. Ortiz'],
      ['MAT-078', 1, 2, 'OC-4377', 'D. Ortiz'],
    ])
    for (const m of items.slice(0, 4)) expect(materialsDemo.get(m.materialCode).stockOnHand, m.materialCode).toBe(m.balanceAfter)
    expect(procurementDemo.list(3, 10).items).toHaveLength(10)
  })

  it('registrar una recepción actualiza el stock, saca la OC del tablero y se puede deshacer', () => {
    const movement = procurementDemo.register(receipt, 'WAREHOUSE', 'Carlos Mena', null)
    expect(movement).toMatchObject({ quantity: 12, balanceAfter: 18, recordedBy: 'C. Mena', document: { kind: 'PO', ref: 'OC-4350', partial: false } })
    expect(procurementDemo.list(1, 10).items[0]!.id).toBe(movement.id)
    expect(materialsDemo.get('MAT-090')).toMatchObject({ stockOnHand: 18, inTransit: 0, position: 18 })
    const toReceive = purchaseOrdersDemo.board().columns.find((c) => c.stage === 'TO_RECEIVE')!
    expect(toReceive.items.map((i) => i.id)).not.toContain('OC-4350')
    expect(demoStore.summary()).toEqual(DEMO_SUMMARY)

    procurementDemo.undo(movement.id)
    expect(materialsDemo.get('MAT-090').stockOnHand).toBe(6)
    expect(purchaseOrdersDemo.board().columns.find((c) => c.stage === 'TO_RECEIVE')!.items.map((i) => i.id)).toContain('OC-4350')
  })

  it('una recepción menor que lo pendiente no cierra la OC (OC-4361 ya recibió 120 de 200 M)', () => {
    expect(procurementDemo.openOrdersFor('MAT-155').find((o) => o.id === 'OC-4361')?.quantity).toBe(80)
    const partial = procurementDemo.preview({ type: 'RECEIPT', materialCode: 'MAT-155', purchaseOrderId: 'OC-4361', quantity: 30, note: '' })
    expect(partial.closes.purchaseOrderId).toBeNull()
    const rest = procurementDemo.preview({ type: 'RECEIPT', materialCode: 'MAT-155', purchaseOrderId: 'OC-4361', quantity: 80, note: '' })
    expect(rest.closes.purchaseOrderId).toBe('OC-4361')
  })

  it('recibir la OC que explica el tránsito baja el tránsito; el consumo mayor que el stock avisa y no se registra', () => {
    const transit = procurementDemo.preview({ type: 'RECEIPT', materialCode: 'MAT-078', purchaseOrderId: 'OC-4466', quantity: 1, note: '' })
    expect(transit.after).toEqual({ onHand: 3, inTransit: 0, position: 3 })

    const draft = { type: 'CONSUMPTION', materialCode: 'MAT-005', workOrder: 'OT-1', quantity: 5, note: '' } as const
    const preview = procurementDemo.preview(draft)
    expect(preview.warnings.some((w) => w.blocking)).toBe(true)
    expect(() => procurementDemo.register(draft, 'WAREHOUSE', 'Carlos Mena', null)).toThrow(/saldo cambió/)
  })

  it('valida como Core: 403 sin ser Bodega, 422 sin motivo de ajuste, sin OT o con cantidad ≤ 0', () => {
    expect(() => procurementDemo.register(receipt, 'ADIN', 'Ana Ríos', null)).toThrow(expect.objectContaining({ status: 403 }))
    expect(() => procurementDemo.register({ type: 'ADJUSTMENT', materialCode: 'MAT-005', direction: 'IN', quantity: 1, note: ' ' }, 'WAREHOUSE', 'Carlos Mena', null)).toThrow(expect.objectContaining({ status: 422 }))
    expect(() => procurementDemo.register({ type: 'CONSUMPTION', materialCode: 'MAT-005', quantity: 1, note: '' }, 'WAREHOUSE', 'Carlos Mena', null)).toThrow(expect.objectContaining({ status: 422 }))
    expect(() => procurementDemo.preview({ ...receipt, quantity: 0 })).toThrow(expect.objectContaining({ status: 422 }))
    expect(procurementDemo.list(1, 10).total).toBe(30)
  })

  it('parseQuantity acepta coma decimal y rechaza cero, negativos y texto', () => {
    expect(parseQuantity('12')).toBe(12)
    expect(parseQuantity('2,5')).toBe(2.5)
    for (const bad of ['0', '-3', 'abc', '', '1,234', '1e3']) expect(parseQuantity(bad), bad).toBeNull()
    expect(formatMovementNumber(1250000)).toBe('1.250.000')
  })
})

describe('pantalla de abastecimiento', () => {
  async function pickMaterial(user: ReturnType<typeof userEvent.setup>, code: string) {
    await user.type(await screen.findByRole('combobox', { name: 'Material' }), code)
    await user.click(await screen.findByRole('option', { name: new RegExp(code) }))
  }

  it('Bodega registra la recepción de MAT-090: vista previa 6 → 18, un solo envío, fila primera y stock 18', async () => {
    const user = userEvent.setup()
    const register = vi.spyOn(procurementDemo, 'register')
    renderAs('WAREHOUSE', '/procurement')
    expect(await screen.findByRole('heading', { level: 1, name: 'Recepción y consumo en bodega' })).toBeInTheDocument()

    await pickMaterial(user, 'MAT-090')
    await waitFor(() => expect(screen.getByLabelText('Orden de compra')).toHaveValue('OC-4350'))
    await user.type(screen.getByLabelText('Cantidad recibida'), '12')

    const balance = await screen.findByTestId('preview-balance')
    expect(balance.querySelector('.pc-preview__from')).toHaveTextContent('6')
    expect(balance.querySelector('.pc-preview__to')).toHaveTextContent('18')
    expect(screen.getByText(/Stock físico en Bodega 2/)).toBeInTheDocument()
    expect(screen.getByText(/Cierra/).textContent).toContain('OC-4350')

    await user.dblClick(screen.getByRole('button', { name: 'Registrar recepción' }))
    expect(await screen.findByText(/Recepción registrada: \+12 JGO de MAT-090/, { selector: '.toast__message' })).toBeInTheDocument()
    expect(register).toHaveBeenCalledTimes(1)

    const table = screen.getByRole('table', { name: 'Últimos movimientos de bodega' })
    const first = within(table).getAllByRole('row')[1]!
    expect(first).toHaveTextContent('MAT-090')
    expect(first).toHaveTextContent('+12 JGO')
    expect(first).toHaveTextContent('18 JGO')
    expect(first).toHaveTextContent('OC-4350')
    expect(materialsDemo.get('MAT-090').stockOnHand).toBe(18)
    // El formulario queda limpio para el siguiente movimiento.
    expect(screen.getByLabelText('Cantidad recibida')).toHaveValue('')
    register.mockRestore()
  })

  it('un consumo mayor que el stock muestra el aviso de la vista previa y bloquea el envío', async () => {
    const user = userEvent.setup()
    renderAs('WAREHOUSE', '/procurement')
    await user.click(await screen.findByRole('radio', { name: /Consumo/ }))
    await pickMaterial(user, 'MAT-005')
    await user.type(screen.getByLabelText('Orden de trabajo'), 'OT-60001')
    await user.type(screen.getByLabelText('Cantidad consumida'), '5')
    expect(await screen.findByText(/supera el stock físico/)).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Registrar consumo' })).toBeDisabled()
  })

  it('una cantidad en cero da error en línea, lleva el foco al campo y no envía', async () => {
    const user = userEvent.setup()
    renderAs('WAREHOUSE', '/procurement')
    await pickMaterial(user, 'MAT-090')
    const field = await screen.findByLabelText('Cantidad recibida')
    await user.type(field, '0')
    expect(await screen.findByText(/mayor que cero/)).toBeInTheDocument()
    expect(field).toHaveAttribute('aria-invalid', 'true')
    const submit = screen.getByRole('button', { name: 'Registrar recepción' })
    expect(submit).toBeEnabled()
    await user.click(submit)
    expect(field).toHaveFocus()
    expect(screen.queryByText(/Recepción registrada/)).not.toBeInTheDocument()
  })

  it('el ajuste pide sentido y motivo obligatorio', async () => {
    const user = userEvent.setup()
    renderAs('WAREHOUSE', '/procurement')
    await user.click(await screen.findByRole('radio', { name: /Ajuste/ }))
    await pickMaterial(user, 'MAT-005')
    await user.type(screen.getByLabelText('Cantidad a ajustar'), '2')
    const submit = screen.getByRole('button', { name: 'Registrar ajuste' })
    expect(submit).toBeEnabled()
    await user.click(submit)
    expect(await screen.findByText('Indica si el ajuste suma o resta.')).toBeInTheDocument()
    expect(screen.getByText('Explica el motivo: queda en el registro.')).toBeInTheDocument()
    expect(screen.getByRole('radiogroup', { name: 'Sentido del ajuste' })).toHaveAttribute('aria-invalid', 'true')
    expect(screen.getByRole('radio', { name: 'Sumar' })).toHaveFocus()
    await user.click(screen.getByRole('radio', { name: 'Sumar' }))
    expect(screen.queryByText('Indica si el ajuste suma o resta.')).not.toBeInTheDocument()
    await user.type(screen.getByLabelText('Motivo del ajuste (obligatorio)'), 'Conteo cíclico')
    expect(screen.queryByText('Explica el motivo: queda en el registro.')).not.toBeInTheDocument()
    await waitFor(() => expect(submit).toBeEnabled())
  })

  it('el selector de tipo se mueve con flechas', async () => {
    const user = userEvent.setup()
    renderAs('WAREHOUSE', '/procurement')
    const receiptRadio = await screen.findByRole('radio', { name: /Recepción/ })
    receiptRadio.focus()
    await user.keyboard('{ArrowRight}')
    expect(screen.getByRole('radio', { name: /Consumo/ })).toHaveAttribute('aria-checked', 'true')
  })

  it.each<Role>(['ADIN', 'PROCUREMENT', 'AUDITOR', 'ENGINEERING', 'MAINTENANCE'])('%s solo consulta: sin formulario y con la franja de Bodega', async (role) => {
    renderAs(role, '/procurement')
    expect(await screen.findByText(/Los movimientos los registra Bodega/)).toBeInTheDocument()
    expect(screen.queryByRole('heading', { name: 'Registrar movimiento' })).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /Registrar (recepción|consumo|ajuste)/ })).not.toBeInTheDocument()
    expect(await screen.findByRole('table', { name: 'Últimos movimientos de bodega' })).toBeInTheDocument()
  })

  it('la tabla pagina de 10 en 10 con ?page=', async () => {
    const user = userEvent.setup()
    renderAs('AUDITOR', '/procurement')
    await screen.findByRole('table', { name: 'Últimos movimientos de bodega' })
    expect(screen.getByText(/Mostrando 1–10 de 30/)).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Página 2' }))
    await waitFor(() => expect(window.location.search).toBe('?page=2'))
    expect(await screen.findByText(/Mostrando 11–20 de 30/)).toBeInTheDocument()
  })

  it('sin movimientos: estado vacío', async () => {
    demoStore.setDataset('empty')
    renderAs('AUDITOR', '/procurement')
    expect(await screen.findByText('Aún no hay movimientos')).toBeInTheDocument()
  })
})
