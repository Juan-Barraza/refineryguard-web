import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { App } from '../../src/app/router/App'
import { AppProviders } from '../../src/app/providers/AppProviders'

function renderApp(path: string) {
  window.history.pushState({}, '', path)
  return render(
    <AppProviders>
      <App />
    </AppProviders>,
  )
}

describe('login y dashboard (modo demo)', () => {
  beforeEach(() => {
    window.sessionStorage.clear()
  })

  it('redirige al login sin sesión', async () => {
    renderApp('/dashboard')
    expect(await screen.findByRole('button', { name: /iniciar sesión/i })).toBeInTheDocument()
  })

  it('entra en modo demo y muestra el dashboard sin la insignia de modo demo en la barra superior', async () => {
    const user = userEvent.setup()
    renderApp('/login')

    await user.click(await screen.findByRole('button', { name: /ADIN/ }))

    expect(await screen.findByRole('heading', { name: 'Prioridades del día' })).toBeInTheDocument()
    expect(screen.queryByText(/modo demo · datos de ejemplo/i)).not.toBeInTheDocument()
    expect(screen.getByText(/\$48\.230/)).toBeInTheDocument()

    const nav = screen.getByRole('navigation', { name: 'Principal' })
    expect(
      within(nav)
        .getAllByRole('link')
        .map((link) => link.textContent || link.querySelector('img')?.getAttribute('alt')),
    ).toEqual([
      'Inicio',
      'Recomendaciones',
      'Materiales',
      'Simulaciones',
      'PrevIA',
      'Órdenes',
      'Proveedores',
      'Mantenimiento',
      'Abastecimiento',
    ])
  })

  it('el enlace de la marca tiene nombre accesible «PrevIA»', async () => {
    const user = userEvent.setup()
    renderApp('/login')
    await user.click(await screen.findByRole('button', { name: /ADIN/ }))
    await screen.findByRole('heading', { name: 'Prioridades del día' })
    const nav = screen.getByRole('navigation', { name: 'Principal' })
    expect(within(nav).getByRole('link', { name: 'PrevIA' })).toHaveAttribute('href', '/dashboard')
  })

  it('muestra N/A cuando no hay demanda', async () => {
    const user = userEvent.setup()
    renderApp('/login')
    await user.click(await screen.findByRole('button', { name: /ADIN/ }))
    const chip = (await screen.findByText(/sin demanda/i)).closest('li')!
    expect(chip).toHaveTextContent('N/A')
  })

  it('compacta el encabezado en una fila y simplifica leyendas sin «Tipos de dato»', async () => {
    const user = userEvent.setup()
    renderApp('/login')
    await user.click(await screen.findByRole('button', { name: /ADIN/ }))

    const heading = await screen.findByRole('heading', { name: 'Prioridades del día' })
    const header = heading.closest('header')!
    expect(within(header).getByRole('button', { name: /actualizar/i })).toBeInTheDocument()
    expect(within(header).getByRole('link', { name: /ver recomendaciones/i })).toHaveAttribute(
      'href',
      '/recommendations',
    )

    expect(screen.queryByText(/tipos de dato/i)).not.toBeInTheDocument()
    expect(screen.queryByText(/histórico \(core\)/i)).not.toBeInTheDocument()
    expect(screen.getByText(/anillo: nivel de servicio/i)).toBeInTheDocument()
  })

  it('renderiza Mapa de riesgo tipo heatmap con enlaces filtrados y sin insignia B > A > C', async () => {
    const user = userEvent.setup()
    renderApp('/login')
    await user.click(await screen.findByRole('button', { name: /ADIN/ }))
    await screen.findByRole('heading', { name: 'Prioridades del día' })

    expect(screen.queryByText(/b\s*>\s*a\s*>\s*c/i)).not.toBeInTheDocument()

    const riskPanel = screen.getByRole('heading', { name: 'Mapa de riesgo por clase' }).closest('section')!
    const criticalB = within(riskPanel).getByRole('link', { name: /clase b, riesgo crítico: 3 materiales/i })
    expect(criticalB).toHaveAttribute('href', '/recommendations?class=B&risk=critical')

    const mediumA = within(riskPanel).getByRole('link', { name: /clase a, riesgo medio: 9 materiales/i })
    expect(mediumA).toHaveAttribute('href', '/recommendations?class=A&risk=medium')

    // Celda en 0 (Clase C crítico) no es enlace muerto
    expect(within(riskPanel).queryByRole('link', { name: /clase c, riesgo crítico/i })).not.toBeInTheDocument()
  })

  it('mejora Prioridades de hoy con barra lateral de riesgo, fechas legibles y enlace al material', async () => {
    const user = userEvent.setup()
    renderApp('/login')
    await user.click(await screen.findByRole('button', { name: /ADIN/ }))
    await screen.findByRole('heading', { name: 'Prioridades del día' })

    const prioritiesPanel = screen.getByRole('heading', { name: 'Prioridades de hoy' }).closest('section')!
    const firstRow = within(prioritiesPanel).getByRole('link', { name: /MAT-021/i })
    expect(firstRow).toHaveAttribute('href', '/recommendations?q=MAT-021')
    expect(firstRow.querySelector('.priority__bar--critical')).toBeInTheDocument()
    expect(within(firstRow).getByText('Hoy')).toBeInTheDocument()

    expect(within(prioritiesPanel).getByText('13 dic')).toBeInTheDocument()
    expect(within(prioritiesPanel).getByText('Sin fecha')).toBeInTheDocument()
  })

  it('entrega valores KPI finales de inmediato con prefers-reduced-motion: reduce', async () => {
    const originalMatchMedia = window.matchMedia
    window.matchMedia = vi.fn().mockImplementation((query: string) => ({
      matches: query.includes('prefers-reduced-motion'),
      media: query,
      onchange: null,
      addListener: vi.fn(),
      removeListener: vi.fn(),
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
      dispatchEvent: vi.fn(),
    }))

    try {
      const user = userEvent.setup()
      renderApp('/login')
      await user.click(await screen.findByRole('button', { name: /ADIN/ }))
      await screen.findByRole('heading', { name: 'Prioridades del día' })
      expect(screen.getByText(/\$48\.230/)).toBeInTheDocument()
      expect(screen.getByText(/91\s*%/)).toBeInTheDocument()
    } finally {
      window.matchMedia = originalMatchMedia
    }
  })
})
