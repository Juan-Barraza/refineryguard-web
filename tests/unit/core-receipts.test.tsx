import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { AppProviders } from '../../src/app/providers/AppProviders'
import { MovementForm } from '../../src/features/procurement/MovementForm'
import { setCsrf } from '../../src/shared/api/client'

const empty = { code: 'MAT-008', description: 'Módulo de variador', unit: 'UND', in_transit: 0, open_orders: [] }
const partial = {
  code: 'MAT-021', description: 'Cable', unit: 'M', in_transit: 3, available_qty: 0,
  stock_on_hand: 0, inventory_position: 3,
  open_orders: [
    { id: 'OC-1', supplier_id: 'PV-1', version: 2, items: [
      { line_no: 1, quantity_ordered: 1, quantity_received: 0.9 },
      { line_no: 3, quantity_ordered: 1.9, quantity_received: 0 },
    ] },
    { id: 'OC-2', supplier_id: 'PV-2', version: 1, items: [{ line_no: 1, quantity_ordered: 1, quantity_received: 0 }] },
  ],
}

function setup(failOnce = false) {
  const user = userEvent.setup()
  window.sessionStorage.clear()
  const post = vi.fn()
  vi.stubGlobal('fetch', async (url: string, request: RequestInit) => {
    if (request.method === 'POST') {
      post(url, JSON.parse(String(request.body)))
      return Response.json({ balances: [{ material_code: partial.code, quantity: 0.2, movement_type: 'RECEIPT' }] })
    }
    if (url.endsWith('/me')) return Response.json({ role: 'WAREHOUSE', display_name: 'Bodega', csrf_token: 'test', permissions: ['materials:read'] })
    if (url.includes('/materials?')) return Response.json({ items: [empty, partial], total: 2 })
    if (failOnce) {
      failOnce = false
      return Response.json({}, { status: 403 })
    }
    if (url.endsWith('/MAT-008')) return Response.json(empty)
    if (url.endsWith('/MAT-021')) return Response.json(partial)
    throw new Error('Ruta inesperada ' + url)
  })
  render(<AppProviders><MovementForm /></AppProviders>)
  async function pick(code: string) {
    const input = await screen.findByLabelText('Material')
    await user.clear(input)
    await user.click(input)
    await user.click(await screen.findByRole('option', { name: new RegExp(code) }))
  }
  return { user, post, pick }
}

afterEach(() => {
  vi.unstubAllGlobals()
  setCsrf(null)
})

describe('Recepciones desde Core', () => {
  it('al cambiar a un material sin pendientes limpia la OC y bloquea cualquier envío', async () => {
    const { user, post, pick } = setup()
    await pick('MAT-021')
    await screen.findByRole('option', { name: /OC-1/ })
    const submit = screen.getByRole('button', { name: 'Registrar recepción' })
    expect(submit).toBeDisabled()
    await user.selectOptions(screen.getByLabelText('Orden de compra'), 'OC-2')
    await user.type(screen.getByLabelText('Cantidad recibida'), '1')
    await pick('MAT-008')
    expect(await screen.findByText(/MAT-008 no tiene órdenes por recibir/)).toBeVisible()
    expect(screen.getByLabelText('Orden de compra')).toHaveValue('')
    expect(screen.getByLabelText('Cantidad recibida')).toBeDisabled()
    expect(submit).toBeDisabled()
    expect(screen.queryByText('Corregido')).toBeNull()
    expect(screen.queryByText('Adjuntar archivo')).toBeNull()
    fireEvent.submit(screen.getByRole('form'))
    expect(post).not.toHaveBeenCalled()
    await user.click(screen.getByRole('radio', { name: /Consumo/ }))
    expect(screen.getByLabelText('Cantidad consumida')).toBeEnabled()
  })

  it('distingue error de consulta de ausencia de órdenes y permite reintentar', async () => {
    const { user, pick } = setup(true)
    await pick('MAT-008')
    expect(await screen.findByText(/No pudimos cargar las órdenes/)).toBeVisible()
    expect(screen.queryByText(/no tiene órdenes/)).toBeNull()
    expect(screen.getByRole('button', { name: 'Registrar recepción' })).toBeDisabled()
    await user.click(screen.getByRole('button', { name: 'Reintentar' }))
    expect(await screen.findByText(/MAT-008 no tiene órdenes/)).toBeVisible()
  })

  it('valida el pendiente de la orden elegida y distribuye una recepción parcial entre líneas', async () => {
    const { user, post, pick } = setup()
    await pick('MAT-021')
    await screen.findByRole('option', { name: /OC-1/ })
    await user.selectOptions(screen.getByLabelText('Orden de compra'), 'OC-1')
    const field = screen.getByLabelText('Cantidad recibida')
    const submit = screen.getByRole('button', { name: 'Registrar recepción' })
    await user.type(field, '3')
    expect(screen.getByText(/supera el pendiente/)).toBeVisible()
    expect(submit).toBeDisabled()
    await user.clear(field)
    await user.type(field, '0,3')
    await waitFor(() => expect(submit).toBeEnabled(), { timeout: 3000 })
    await user.click(submit)
    await waitFor(() => expect(post).toHaveBeenCalledTimes(1))
    expect(post).toHaveBeenCalledWith('/api/v1/purchase-orders/OC-1/events', expect.objectContaining({
      expected_version: 2, event_type: 'RECEIPT_RECORDED',
      line_receipts: [{ line_no: 1, quantity_received: 0.1 }, { line_no: 3, quantity_received: 0.2 }],
    }))
    expect(await screen.findByText(/Recepción registrada: \+0,3 M de MAT-021/)).toBeVisible()
  })
})
