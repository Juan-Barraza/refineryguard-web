import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { AppProviders } from '../../src/app/providers/AppProviders'
import { App } from '../../src/app/router/App'
import { simulationPolling } from '../../src/features/simulations/hooks'
import { simulationsDemo } from '../../src/features/simulations/demo'
import { DEMO_SUMMARY, demoStore } from '../../src/features/recommendations/demo'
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
  simulationsDemo.reset()
  simulationPolling.ms = 3000
})

describe('simulación SIM-0093 (Figma 07)', () => {
  it('muestra 91 % → 96 %, los deltas con signo y la marca de simulado', async () => {
    renderAs('ADIN', '/simulations/SIM-0093')
    expect(await screen.findByRole('heading', { level: 1, name: 'Referencia frente a candidata' })).toBeInTheDocument()
    expect(screen.getByText(/Resultado simulado, no ahorro real/)).toBeInTheDocument()
    const compare = screen.getByRole('region', { name: 'Referencia frente a candidata' })
    expect(within(compare).getByText(`91${nbsp}%`)).toBeInTheDocument()
    expect(within(compare).getByText(`96${nbsp}%`)).toBeInTheDocument()
    expect(within(compare).getByText(`+5${nbsp}pp`)).toBeInTheDocument()
    expect(within(compare).getByText('−8')).toBeInTheDocument()
    expect(within(compare).getByText(`+$3.640${nbsp}M`)).toBeInTheDocument()
    expect(within(compare).getByText(`−$1.430${nbsp}M`)).toBeInTheDocument()
    expect(screen.getByText(/Escenario simulado/)).toHaveTextContent('SIM-0093')
    // El delta se dice con texto, no solo con color: capital sube (empeora), el resto mejora.
    const capital = within(compare).getByText(`+$3.640${nbsp}M`).closest('li')!
    expect(capital).toHaveTextContent('empeora')
    expect(within(compare).getByText(`+5${nbsp}pp`).closest('li')).toHaveTextContent('mejora')
    // Los supuestos y la tabla alternativa del gráfico.
    expect(screen.getByText('n = 300')).toBeInTheDocument()
    expect(screen.getByText('analytics v1.4')).toBeInTheDocument()
    expect(screen.getByRole('table', { name: 'Nivel de servicio simulado por mes' })).toBeInTheDocument()
  })

  it('lista el servicio por material y muestra N/A cuando no hay dato', async () => {
    renderAs('ADIN', '/simulations/SIM-0093')
    const section = (await screen.findByRole('heading', { name: 'Servicio por material' })).closest('section')!
    expect(within(section).getByText('Sello mecánico bomba P-101')).toBeInTheDocument()
    const row = within(section).getByText('MAT-140').closest('li')!
    expect(row).toHaveTextContent(/N\/A.*N\/A/)
    expect(row).not.toHaveTextContent('0 %')
  })

  it('peor caso: todo en null → «N/A», sin serie mensual y sin gráfico roto', async () => {
    demoStore.setDataset('worst')
    renderAs('ADIN', '/simulations/SIM-0093')
    expect(await screen.findByText('Sin serie mensual')).toBeInTheDocument()
    expect(screen.queryByRole('table', { name: 'Nivel de servicio simulado por mes' })).not.toBeInTheDocument()
    const compare = screen.getByRole('region', { name: 'Referencia frente a candidata' })
    expect(within(compare).getAllByText('N/A').length).toBeGreaterThanOrEqual(8)
    expect(within(compare).getAllByText('—').length).toBe(4)
  })

  it('una simulación inexistente muestra «No encontramos»', async () => {
    renderAs('ADIN', '/simulations/SIM-9999')
    expect(await screen.findByText('No encontramos SIM-9999')).toBeInTheDocument()
  })

  it('una simulación fallida lo dice y ofrece volver a la última terminada', async () => {
    renderAs('ADIN', '/simulations/SIM-0091')
    expect(await screen.findByText('La simulación no terminó')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Ver la última terminada' })).toBeInTheDocument()
  })

  it('SIM-0094 en curso consulta cada pocos segundos y se actualiza al terminar', async () => {
    simulationPolling.ms = 30
    renderAs('ADIN', '/simulations/SIM-0094')
    const bar = await screen.findByRole('progressbar', { name: 'Avance de la simulación' })
    expect(bar).toHaveAttribute('aria-valuenow', '40')
    // Mientras corre no se puede proponer.
    expect(screen.getByRole('button', { name: 'Proponer revisión de política' })).toBeDisabled()
    await waitFor(() => expect(screen.getByRole('region', { name: 'Referencia frente a candidata' })).toBeInTheDocument(), { timeout: 3000 })
    expect(screen.queryByRole('progressbar')).not.toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Proponer revisión de política' })).toBeEnabled()
  })

  it('/simulations redirige a la última simulación terminada', async () => {
    renderAs('ADIN', '/simulations')
    await screen.findByRole('heading', { level: 1, name: 'Referencia frente a candidata' })
    expect(window.location.pathname).toBe('/simulations/SIM-0093')
  })

  it('sin simulaciones, /simulations explica que aún no hay', async () => {
    demoStore.setDataset('empty')
    renderAs('ADIN', '/simulations')
    expect(await screen.findByText('Aún no hay simulaciones')).toBeInTheDocument()
  })
})

describe('permisos y propuesta de revisión', () => {
  it('solo ADIN ve «Proponer revisión de política»; los demás roles consultan sin botones', async () => {
    for (const role of ['ENGINEERING', 'PROCUREMENT', 'WAREHOUSE', 'AUDITOR'] as const) {
      const { unmount } = renderAs(role, '/simulations/SIM-0093')
      await screen.findByRole('heading', { level: 1, name: 'Referencia frente a candidata' })
      expect(screen.queryByRole('button', { name: 'Proponer revisión de política' }), role).not.toBeInTheDocument()
      expect(screen.queryByRole('button', { name: 'Duplicar supuestos' }), role).not.toBeInTheDocument()
      unmount()
      window.sessionStorage.clear()
    }
    renderAs('ADIN', '/simulations/SIM-0093')
    expect(await screen.findByRole('button', { name: 'Proponer revisión de política' })).toBeEnabled()
  })

  it('«Duplicar supuestos» está deshabilitado y explica por qué', async () => {
    renderAs('ADIN', '/simulations/SIM-0093')
    const button = await screen.findByRole('button', { name: 'Duplicar supuestos' })
    expect(button).toBeDisabled()
    expect(button).toHaveAttribute('title', expect.stringContaining('pantalla'))
  })

  it('el motivo es obligatorio, hay un solo envío y el toast permite deshacer', async () => {
    const user = userEvent.setup()
    const propose = vi.spyOn(simulationsDemo, 'propose')
    const recommendationsBefore = demoStore.summary()
    renderAs('ADIN', '/simulations/SIM-0093')
    await user.click(await screen.findByRole('button', { name: 'Proponer revisión de política' }))

    const dialog = await screen.findByRole('dialog')
    const confirm = within(dialog).getByRole('button', { name: 'Confirmar propuesta' })
    expect(confirm).toBeEnabled()
    await user.click(confirm)
    expect(await within(dialog).findByText('Escribe el motivo: queda en la auditoría.')).toBeInTheDocument()
    expect(propose).not.toHaveBeenCalled()
    await user.type(within(dialog).getByLabelText('Motivo (obligatorio)'), 'La candidata reduce faltantes sin salirse del capital')
    expect(confirm).toBeEnabled()
    await user.dblClick(confirm)

    expect(await screen.findByText(/Propuesta enviada/, { selector: '.toast__message' })).toBeInTheDocument()
    expect(propose).toHaveBeenCalledTimes(1)
    expect(await screen.findByRole('heading', { name: 'Propuesta enviada' })).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Proponer revisión de política' })).not.toBeInTheDocument()
    expect(screen.getByRole('link', { name: /Ver en Recomendaciones/ })).toBeInTheDocument()
    // No añade filas a Recomendaciones: el resumen sigue en 18/6/9/4/63.
    expect(demoStore.summary()).toEqual(recommendationsBefore)
    expect(Object.values(DEMO_SUMMARY)).toEqual([18, 6, 9, 4, 63])

    await user.click(screen.getByRole('button', { name: 'Deshacer' }))
    expect(await screen.findByRole('button', { name: 'Proponer revisión de política' })).toBeInTheDocument()
    propose.mockRestore()
  })
})
