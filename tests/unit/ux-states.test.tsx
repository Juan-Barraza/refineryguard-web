import { act, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { useRef, useState } from 'react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { AppProviders } from '../../src/app/providers/AppProviders'
import { App } from '../../src/app/router/App'
import { demoStore } from '../../src/features/recommendations/demo'
import { purchaseOrdersDemo } from '../../src/features/purchase-orders/demo'
import { LoadingRegion } from '../../src/shared/components/LoadingRegion'
import { OfflineBanner } from '../../src/shared/components/OfflineBanner'
import { StateCard } from '../../src/shared/components/StateCard'
import { FieldMessage } from '../../src/shared/forms/FieldMessage'
import { useFieldValidation } from '../../src/shared/forms/useFieldValidation'
import { useDelayedFlag } from '../../src/shared/hooks/useDelayedFlag'

function setOnline(value: boolean) {
  Object.defineProperty(window.navigator, 'onLine', { configurable: true, get: () => value })
  window.dispatchEvent(new Event(value ? 'online' : 'offline'))
}

afterEach(() => {
  vi.useRealTimers()
  setOnline(true)
})

describe('StateCard', () => {
  it('«filtered» se distingue del vacío real y ofrece acción principal y secundaria', async () => {
    const onClear = vi.fn()
    const onOther = vi.fn()
    render(
      <StateCard kind="filtered" primary actionLabel="Limpiar filtros" onAction={onClear} secondaryLabel="Ver todo" onSecondary={onOther} code="MAT-021" />,
    )
    expect(screen.getByRole('status')).toBeInTheDocument()
    expect(screen.getByRole('heading', { level: 2, name: 'Sin coincidencias' })).toBeInTheDocument()
    expect(screen.getByText('MAT-021')).toHaveAttribute('translate', 'no')
    const clear = screen.getByRole('button', { name: 'Limpiar filtros' })
    expect(clear).toHaveClass('btn-primary')
    await userEvent.click(clear)
    await userEvent.click(screen.getByRole('button', { name: 'Ver todo' }))
    expect(onClear).toHaveBeenCalledTimes(1)
    expect(onOther).toHaveBeenCalledTimes(1)
  })

  it('el vacío real usa el botón secundario por defecto y headingLevel 1 pinta un h1', () => {
    render(<StateCard kind="empty" headingLevel={1} actionLabel="Ver catálogo" onAction={() => {}} />)
    expect(screen.getByRole('heading', { level: 1 })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Ver catálogo' })).toHaveClass('btn-secondary')
  })
})

describe('useDelayedFlag', () => {
  function Probe({ active }: { active: boolean }) {
    return <span data-testid="flag">{String(useDelayedFlag(active, { delay: 150, minVisible: 400 }))}</span>
  }

  it('no aparece si la carga dura menos de 150 ms y, una vez visible, dura al menos 400 ms', () => {
    vi.useFakeTimers()
    const { rerender } = render(<Probe active />)
    act(() => { vi.advanceTimersByTime(100) })
    rerender(<Probe active={false} />)
    act(() => { vi.advanceTimersByTime(1000) })
    expect(screen.getByTestId('flag')).toHaveTextContent('false')

    rerender(<Probe active />)
    act(() => { vi.advanceTimersByTime(160) })
    expect(screen.getByTestId('flag')).toHaveTextContent('true')
    act(() => { vi.advanceTimersByTime(100) })
    rerender(<Probe active={false} />)
    act(() => { vi.advanceTimersByTime(200) })
    expect(screen.getByTestId('flag')).toHaveTextContent('true')
    act(() => { vi.advanceTimersByTime(300) })
    expect(screen.getByTestId('flag')).toHaveTextContent('false')
  })
})

describe('LoadingRegion', () => {
  it('reserva el alto sin pintar la silueta, la muestra tras 150 ms, anuncia la carga y avisa a los 6 s', () => {
    vi.useFakeTimers()
    render(
      <LoadingRegion label="materiales" minHeight={320}>
        <div data-testid="silueta" />
      </LoadingRegion>,
    )
    expect(screen.getByRole('status')).toHaveTextContent('Cargando materiales…')
    expect(screen.queryByTestId('silueta')).toBeNull()
    expect(document.querySelector('.loading-region')).toHaveStyle({ minHeight: '320px' })
    act(() => { vi.advanceTimersByTime(160) })
    expect(screen.getByTestId('silueta')).toBeInTheDocument()
    expect(screen.queryByText(/tardando más/)).toBeNull()
    act(() => { vi.advanceTimersByTime(6000) })
    expect(screen.getByText('Está tardando más de lo normal…')).toBeInTheDocument()
  })

  it('sin red explica que cargará al volver la conexión', () => {
    setOnline(false)
    render(<LoadingRegion label="materiales"><div /></LoadingRegion>)
    expect(screen.getByText(/Sin conexión\. Cargaremos esta pantalla/)).toBeInTheDocument()
  })
})

describe('OfflineBanner', () => {
  function renderBanner() {
    const client = new QueryClient()
    return render(
      <QueryClientProvider client={client}>
        <OfflineBanner />
      </QueryClientProvider>,
    )
  }

  it('avisa al perder la red y confirma 4 s al recuperarla', () => {
    vi.useFakeTimers()
    renderBanner()
    expect(screen.queryByRole('status')).toBeNull()
    act(() => setOnline(false))
    expect(screen.getByRole('status')).toHaveTextContent('Sin conexión. Estás viendo la última información cargada.')
    expect(screen.getByRole('status')).toHaveTextContent('Para registrar o aprobar necesitas conexión.')
    act(() => setOnline(true))
    expect(screen.getByRole('status')).toHaveTextContent('Conexión restablecida')
    act(() => { vi.advanceTimersByTime(4100) })
    expect(screen.queryByRole('status')).toBeNull()
  })
})

describe('useFieldValidation + FieldMessage', () => {
  function Form() {
    const ref = useRef<HTMLFormElement>(null)
    const [name, setName] = useState('')
    const v = useFieldValidation({ name: name.trim() ? undefined : 'Escribe el nombre.' }, { formRef: ref })
    return (
      <form ref={ref} onSubmit={(e) => { e.preventDefault(); v.attempt() }}>
        <input
          aria-label="Nombre"
          value={name}
          onChange={(e) => setName(e.target.value)}
          onBlur={() => v.touch('name')}
          aria-invalid={v.error('name') ? true : undefined}
          aria-describedby="name-msg"
        />
        <FieldMessage id="name-msg" error={v.error('name')} valid={v.valid('name')} />
        <button type="submit">Enviar</button>
      </form>
    )
  }

  it('salir del campo vacío muestra el error; corregir lo quita sin borrar lo escrito y marca válido', async () => {
    render(<Form />)
    const input = screen.getByLabelText('Nombre')
    expect(screen.queryByText('Escribe el nombre.')).toBeNull()
    await userEvent.click(input)
    await userEvent.tab()
    expect(screen.getByText('Escribe el nombre.')).toBeInTheDocument()
    expect(input).toHaveAttribute('aria-invalid', 'true')
    await userEvent.type(input, 'Ana')
    expect(screen.queryByText('Escribe el nombre.')).toBeNull()
    expect(input).toHaveValue('Ana')
    expect(screen.getByText('Corregido')).toBeInTheDocument()
  })

  it('enviar vacío muestra el error y lleva el foco al primer campo inválido', async () => {
    render(<Form />)
    await userEvent.click(screen.getByRole('button', { name: 'Enviar' }))
    expect(screen.getByText('Escribe el nombre.')).toBeInTheDocument()
    expect(screen.getByLabelText('Nombre')).toHaveFocus()
  })
})

describe('ruta inexistente', () => {
  beforeEach(() => {
    window.sessionStorage.clear()
    window.sessionStorage.setItem('ecostock.demo-role', 'ADIN')
    demoStore.reset()
    purchaseOrdersDemo.reset()
  })

  it('muestra la 404 con el código reconocido, un solo h1 y dos salidas (sin redirigir)', async () => {
    window.history.pushState({}, '', '/x/MAT-021')
    render(<AppProviders><App /></AppProviders>)
    expect(await screen.findByRole('heading', { level: 1, name: 'Esta página no existe' })).toBeInTheDocument()
    expect(screen.getAllByRole('heading', { level: 1 })).toHaveLength(1)
    expect(screen.getByText('MAT-021')).toBeInTheDocument()
    expect(window.location.pathname).toBe('/x/MAT-021')
    expect(screen.getByRole('button', { name: 'Ir al Centro de mando' })).toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'Buscar material' }))
    expect(await screen.findByRole('dialog', { name: /buscador rápido/i })).toBeInTheDocument()
  })

  it('la raíz «/» redirige al Centro de mando y no cae en la 404', async () => {
    window.history.pushState({}, '', '/')
    render(<AppProviders><App /></AppProviders>)
    await waitFor(() => expect(window.location.pathname).toBe('/dashboard'))
    expect(screen.queryByText('Esta página no existe')).not.toBeInTheDocument()
  })

  it('recorta una ruta larguísima en el chip de la 404', async () => {
    const largo = `/materiales/${'a'.repeat(120)}`
    window.history.pushState({}, '', largo)
    render(<AppProviders><App /></AppProviders>)
    await screen.findByRole('heading', { level: 1, name: 'Esta página no existe' })
    const chip = document.querySelector('.state-card__code') as HTMLElement
    expect(chip.textContent!.length).toBeLessThanOrEqual(48)
    expect(chip.textContent!.endsWith('…')).toBe(true)
  })
})

describe('sin conexión en la aplicación', () => {
  beforeEach(() => {
    window.sessionStorage.clear()
    window.sessionStorage.setItem('ecostock.demo-role', 'ADIN')
    demoStore.reset()
    purchaseOrdersDemo.reset()
  })

  it('avisa en la barra y el banner, y deshabilita las acciones de escritura con su nota', async () => {
    window.history.pushState({}, '', '/recommendations/REC-0142')
    render(<AppProviders><App /></AppProviders>)
    const approve = await screen.findByRole('button', { name: 'Aprobar' })
    expect(approve).toBeEnabled()

    act(() => setOnline(false))
    expect(approve).toBeDisabled()
    expect(approve).toHaveAttribute('title', 'Necesitas conexión para esta acción')
    expect(screen.getAllByText(/Sin conexión/).length).toBeGreaterThan(1)
    expect(screen.getByText('Necesitas conexión para validar, aprobar o rechazar.')).toBeInTheDocument()

    act(() => setOnline(true))
    expect(approve).toBeEnabled()
    expect(screen.getByText('Conexión restablecida.')).toBeInTheDocument()
  })
})
