import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { AssistantOrb, ConnectedAssistantOrb, deriveOrbState } from '../../src/features/assistant/AssistantOrb'
import { AssistantPanel } from '../../src/features/assistant/AssistantPanel'
import { AssistantProvider, useAssistant } from '../../src/features/assistant/AssistantProvider'
import { EngineControl } from '../../src/features/assistant/EngineControl'
import { GlassDock } from '../../src/features/assistant/GlassDock'
import { demoAssistant } from '../../src/features/assistant/demo'
import { SessionProvider } from '../../src/features/auth/session'

function renderWithProviders(ui: React.ReactElement, initialEntry = '/dashboard') {
  window.sessionStorage.setItem('ecostock.demo-role', 'ADIN')
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  return render(
    <QueryClientProvider client={client}>
      <SessionProvider>
        <MemoryRouter initialEntries={[initialEntry]}>
          <AssistantProvider>{ui}</AssistantProvider>
        </MemoryRouter>
      </SessionProvider>
    </QueryClientProvider>,
  )
}

function AskProbe() {
  const { ask } = useAssistant()
  return (
    <>
      <ConnectedAssistantOrb size={36} />
      <button type="button" onClick={() => ask('MAT-021')}>
        Preguntar prueba
      </button>
    </>
  )
}

beforeEach(() => {
  window.sessionStorage.clear()
  demoAssistant.engine = 'LLM'
  demoAssistant.delayMs = [0, 0]
})

afterEach(() => {
  window.history.pushState({}, '', '/')
  vi.restoreAllMocks()
})

describe('deriveOrbState', () => {
  it('prioriza thinking > error > offline > speaking > listening > idle', () => {
    expect(deriveOrbState({ busy: true, engine: 'DOWN', lastTurnState: 'error', speaking: true, interacting: true, offline: true })).toBe('thinking')
    expect(deriveOrbState({ busy: false, engine: 'DOWN', speaking: true, interacting: true, offline: true })).toBe('error')
    expect(deriveOrbState({ busy: false, engine: 'LLM', lastTurnState: 'error' })).toBe('error')
    expect(deriveOrbState({ busy: false, engine: 'LLM', offline: true, speaking: true })).toBe('offline')
    expect(deriveOrbState({ busy: false, engine: 'RULES' })).toBe('offline')
    expect(deriveOrbState({ busy: false, engine: 'LLM', speaking: true, interacting: true })).toBe('speaking')
    expect(deriveOrbState({ busy: false, engine: 'LLM', interacting: true })).toBe('listening')
    expect(deriveOrbState({ busy: false, engine: 'LLM' })).toBe('idle')
  })
})

describe('AssistantOrb', () => {
  it('renderiza en jsdom sin errores de WebGPU, con iris y estado explícito', () => {
    const { container, rerender } = render(<AssistantOrb state="idle" size={30} />)
    const orb = container.querySelector('.previa-orb')
    expect(orb).toHaveAttribute('data-state', 'idle')
    expect(orb).toHaveAttribute('data-gpu-ready', 'false')
    expect(orb).toHaveAttribute('aria-hidden', 'true')
    expect(orb?.querySelector('.previa-orb__iris')).toBeInTheDocument()

    rerender(<AssistantOrb state="thinking" size={36} label="Orbe pensando" />)
    expect(screen.getByRole('img', { name: 'Orbe pensando' })).toHaveAttribute('data-state', 'thinking')

    rerender(<AssistantOrb state="offline" size={52} label="Orbe sin conexión" />)
    const offlineOrb = screen.getByRole('img', { name: 'Orbe sin conexión' })
    expect(offlineOrb).toHaveAttribute('data-state', 'offline')
    expect(offlineOrb.querySelector('.previa-orb__iris')).toBeInTheDocument()
  })

  it('refleja thinking, speaking y error desde AssistantProvider', async () => {
    demoAssistant.delayMs = [120, 120]
    const user = userEvent.setup()
    const { container } = renderWithProviders(<AskProbe />, '/dashboard?asistente=1')

    expect(container.querySelector('.previa-orb')).toHaveAttribute('data-state', 'idle')

    await user.click(screen.getByRole('button', { name: 'Preguntar prueba' }))
    expect(container.querySelector('.previa-orb')).toHaveAttribute('data-state', 'thinking')

    await waitFor(() => {
      expect(container.querySelector('.previa-orb')).toHaveAttribute('data-state', 'speaking')
    })
  })

  it('refleja error cuando el motor está caído', async () => {
    demoAssistant.engine = 'DOWN'
    const { container } = renderWithProviders(<ConnectedAssistantOrb size={36} />, '/dashboard?asistente=1')
    await waitFor(() => {
      expect(container.querySelector('.previa-orb')).toHaveAttribute('data-state', 'error')
    })
  })
})

describe('GlassDock', () => {
  it('mantiene el enlace «Pregúntale a PrevIA», reacciona en hover/focus y soporta acceso opcional a búsqueda', async () => {
    const onOpenSearch = vi.fn()
    const user = userEvent.setup()
    const { container } = renderWithProviders(<GlassDock onOpenSearch={onOpenSearch} />, '/materials?class=B')

    const link = screen.getByRole('link', { name: /pregúntale a previa/i })
    expect(link).toHaveAttribute('href', '/materials?class=B&asistente=1')
    expect(container.querySelector('.previa-orb')).toHaveAttribute('data-state', 'idle')

    fireEvent.mouseEnter(link)
    expect(container.querySelector('.previa-orb')).toHaveAttribute('data-state', 'listening')
    fireEvent.mouseLeave(link)
    expect(container.querySelector('.previa-orb')).toHaveAttribute('data-state', 'idle')

    fireEvent.focus(link)
    expect(container.querySelector('.previa-orb')).toHaveAttribute('data-state', 'listening')
    fireEvent.blur(link)
    expect(container.querySelector('.previa-orb')).toHaveAttribute('data-state', 'idle')

    await user.click(screen.getByRole('button', { name: /buscar pantallas y materiales/i }))
    expect(onOpenSearch).toHaveBeenCalledTimes(1)
  })

  it('se oculta cuando el panel está abierto y devuelve el foco al cerrarlo', async () => {
    const user = userEvent.setup()
    const { container } = renderWithProviders(
      <Routes>
        <Route
          path="*"
          element={
            <>
              <GlassDock />
              <AssistantPanel />
            </>
          }
        />
      </Routes>,
      '/dashboard',
    )

    const link = screen.getByRole('link', { name: /pregúntale a previa/i })
    await user.click(link)
    expect(await screen.findByRole('dialog', { name: 'Asistente PrevIA' })).toBeInTheDocument()
    expect(container.querySelector('.glass-dock')).toHaveClass('glass-dock--hidden')

    await user.click(screen.getByRole('button', { name: 'Cerrar asistente' }))
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
    expect(container.querySelector('.glass-dock')).not.toHaveClass('glass-dock--hidden')
    expect(link).toHaveFocus()
  })
})

describe('EngineControl (?dev=1)', () => {
  it('permanece oculto cuando la URL no incluye ?dev=1', () => {
    window.history.pushState({}, '', '/dashboard')
    renderWithProviders(<EngineControl />)
    expect(screen.queryByRole('group', { name: /motor del asistente/i })).not.toBeInTheDocument()
  })

  it('se muestra y permite cambiar de motor cuando la URL incluye ?dev=1', async () => {
    const user = userEvent.setup()
    window.history.pushState({}, '', '/dashboard?dev=1')
    renderWithProviders(<EngineControl />)

    const group = screen.getByRole('group', { name: /motor del asistente/i })
    expect(group).toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: 'Sin LLM' }))
    expect(demoAssistant.engine).toBe('RULES')

    await user.click(screen.getByRole('button', { name: 'Caído' }))
    expect(demoAssistant.engine).toBe('DOWN')
  })
})
