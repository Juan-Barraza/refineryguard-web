import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { AppProviders } from '../../src/app/providers/AppProviders'
import { App } from '../../src/app/router/App'
import { purchaseOrdersDemo } from '../../src/features/purchase-orders/demo'
import { demoStore } from '../../src/features/recommendations/demo'
import { procurementDemo } from '../../src/features/procurement/demo'

function renderAt(path: string) {
  window.sessionStorage.setItem('ecostock.demo-role', 'WAREHOUSE')
  window.history.pushState({}, '', path)
  return render(<AppProviders><App /></AppProviders>)
}

beforeEach(() => {
  window.sessionStorage.clear()
  demoStore.reset()
  purchaseOrdersDemo.reset()
})

describe('Abastecimiento: validación en línea', () => {
  it('salir de un campo obligatorio vacío lo marca y deja el mensaje ligado por aria-describedby', async () => {
    const user = userEvent.setup()
    renderAt('/procurement')
    const material = await screen.findByRole('combobox', { name: 'Material' })
    await user.click(material)
    await user.tab()
    const message = await screen.findByText('Elige el material que entra o sale.')
    expect(material).toHaveAttribute('aria-invalid', 'true')
    expect(material.getAttribute('aria-describedby')).toBe(message.closest('p')!.id)
  })

  it('enviar vacío muestra todos los faltantes a la vez, enfoca el primero y no registra nada', async () => {
    const user = userEvent.setup()
    const preview = vi.spyOn(procurementDemo, 'preview')
    renderAt('/procurement')
    await user.click(await screen.findByRole('button', { name: 'Registrar recepción' }))
    expect(await screen.findByText('Elige el material que entra o sale.')).toBeInTheDocument()
    expect(screen.getByText('Elige la orden que estás recibiendo.')).toBeInTheDocument()
    expect(screen.getByText('Escribe la cantidad.')).toBeInTheDocument()
    expect(screen.getByRole('combobox', { name: 'Material' })).toHaveFocus()
    expect(screen.queryByText(/Recepción registrada/)).not.toBeInTheDocument()
    preview.mockRestore()
  })

  it('el consumo pide la orden de trabajo y el error se quita al escribirla, sin borrar lo escrito', async () => {
    const user = userEvent.setup()
    renderAt('/procurement')
    await user.click(await screen.findByRole('radio', { name: /Consumo/ }))
    const work = screen.getByLabelText('Orden de trabajo')
    await user.click(work)
    await user.tab()
    expect(await screen.findByText('Escribe la orden de trabajo, p. ej. OT-55990.')).toBeInTheDocument()
    await user.type(work, 'OT-60001')
    await waitFor(() => expect(screen.queryByText('Escribe la orden de trabajo, p. ej. OT-55990.')).not.toBeInTheDocument())
    expect(work).toHaveValue('OT-60001')
    expect(work).not.toHaveAttribute('aria-invalid')
    expect(within(work.closest('.pc-field') as HTMLElement).getByText('Corregido')).toBeInTheDocument()
  })

  it('cambiar de tipo borra los errores del tipo anterior', async () => {
    const user = userEvent.setup()
    renderAt('/procurement')
    await user.click(await screen.findByRole('button', { name: 'Registrar recepción' }))
    expect(await screen.findByText('Elige la orden que estás recibiendo.')).toBeInTheDocument()
    await user.click(screen.getByRole('radio', { name: /Consumo/ }))
    expect(screen.queryByText('Elige la orden que estás recibiendo.')).not.toBeInTheDocument()
    expect(screen.queryByText('Elige el material que entra o sale.')).not.toBeInTheDocument()
  })
})
