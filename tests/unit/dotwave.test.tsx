import { render, screen } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { AppProviders } from '../../src/app/providers/AppProviders'
import { App } from '../../src/app/router/App'
import { DotWave } from '../../src/features/auth/DotWave'

function fakeContext() {
  return {
    clearRect: vi.fn(),
    setTransform: vi.fn(),
    beginPath: vi.fn(),
    arc: vi.fn(),
    fill: vi.fn(),
    fillStyle: '',
    globalAlpha: 1,
    shadowBlur: 0,
    shadowColor: '',
  }
}

function mockMatchMedia(reduced: boolean) {
  const listeners = new Set<(e: MediaQueryListEvent) => void>()
  window.matchMedia = vi.fn().mockImplementation(() => ({
    matches: reduced,
    addEventListener: (_: string, cb: (e: MediaQueryListEvent) => void) => listeners.add(cb),
    removeEventListener: (_: string, cb: (e: MediaQueryListEvent) => void) => listeners.delete(cb),
  })) as unknown as typeof window.matchMedia
  return listeners
}

describe('DotWave (fondo del login)', () => {
  beforeEach(() => {
    mockMatchMedia(false)
  })

  afterEach(() => {
    vi.restoreAllMocks()
  })

  it('es decorativo: contenedor y lienzo ocultos a lectores de pantalla', () => {
    const { container } = render(<DotWave />)
    expect(container.querySelector('.dotwave')).toHaveAttribute('aria-hidden', 'true')
    expect(container.querySelector('canvas')).toBeInTheDocument()
  })

  it('no falla ni programa animación si no hay contexto 2D', () => {
    const raf = vi.spyOn(window, 'requestAnimationFrame')
    expect(() => render(<DotWave />)).not.toThrow()
    expect(raf).not.toHaveBeenCalled()
  })

  it('con prefers-reduced-motion dibuja un solo fotograma y no programa rAF', () => {
    mockMatchMedia(true)
    const ctx = fakeContext()
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(ctx as unknown as CanvasRenderingContext2D)
    const raf = vi.spyOn(window, 'requestAnimationFrame')
    render(<DotWave />)
    expect(raf).not.toHaveBeenCalled()
    expect(ctx.clearRect).toHaveBeenCalledTimes(1)
  })

  it('al desmontar cancela el rAF y desconecta el ResizeObserver', () => {
    const ctx = fakeContext()
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(ctx as unknown as CanvasRenderingContext2D)
    const disconnect = vi.fn()
    class RO {
      observe() {}
      unobserve() {}
      disconnect = disconnect
    }
    const original = globalThis.ResizeObserver
    globalThis.ResizeObserver = RO as unknown as typeof ResizeObserver
    const raf = vi.spyOn(window, 'requestAnimationFrame').mockReturnValue(42)
    const cancel = vi.spyOn(window, 'cancelAnimationFrame')

    const { unmount } = render(<DotWave />)
    expect(raf).toHaveBeenCalled()
    unmount()

    expect(cancel).toHaveBeenCalledWith(42)
    expect(disconnect).toHaveBeenCalled()
    globalThis.ResizeObserver = original
  })
})

describe('login con Dot Wave', () => {
  it('conserva el h1 «PrevIA», el botón SSO y los 8 roles demo', async () => {
    window.sessionStorage.clear()
    window.history.pushState({}, '', '/login')
    render(
      <AppProviders>
        <App />
      </AppProviders>,
    )
    expect(await screen.findByRole('heading', { level: 1, name: 'PrevIA' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /continuar con sso corporativo/i })).toBeInTheDocument()
    expect(document.querySelectorAll('.role-chip')).toHaveLength(8)
    expect(document.querySelector('.login__dots')).toHaveAttribute('aria-hidden', 'true')
  })
})

