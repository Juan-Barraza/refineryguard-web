import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { AppProviders } from '../../src/app/providers/AppProviders'
import {
  CommandSearch,
  CommandSearchProvider,
  CommandSearchTrigger,
} from '../../src/features/command-search/CommandSearch'
import { APP_SCREENS, filterScreens } from '../../src/features/command-search/screens'
import { demoStore } from '../../src/features/recommendations/demo'
import type { Role } from '../../src/shared/types/roles'

function LocationProbe() {
  const { pathname, search } = useLocation()
  return <output data-testid="location">{`${pathname}${search}`}</output>
}

function renderHarness(
  role: Role | null = 'ADIN',
  withProvider = true,
) {
  window.sessionStorage.clear()
  if (role) window.sessionStorage.setItem('ecostock.demo-role', role)

  const body = (
    <>
      <header>
        <CommandSearchTrigger />
        <input aria-label="Campo externo" />
      </header>
      <main>
        <Routes>
          <Route path="*" element={<LocationProbe />} />
        </Routes>
      </main>
      <CommandSearch />
    </>
  )

  return render(
    <AppProviders>
      <MemoryRouter initialEntries={['/dashboard']}>
        {withProvider ? <CommandSearchProvider>{body}</CommandSearchProvider> : body}
      </MemoryRouter>
    </AppProviders>,
  )
}

beforeEach(() => {
  window.sessionStorage.clear()
  demoStore.reset()
})

afterEach(() => {
  demoStore.reset()
})

describe('screens.ts — catálogo y filtrado por rol', () => {
  it('no devuelve pantallas sin sesión activa', () => {
    expect(filterScreens(APP_SCREENS, '', undefined)).toEqual([])
  })

  it('normaliza tildes y filtra por palabras clave', () => {
    const matches = filterScreens(APP_SCREENS, 'ordenes', 'ADIN')
    expect(matches.map((s) => s.route)).toContain('/purchase-orders')
  })

  it('respeta allowedRoles cuando una pantalla restringe roles', () => {
    const restricted = [
      ...APP_SCREENS,
      {
        id: 'only-admin',
        route: '/admin-test',
        name: 'Solo Admin',
        section: 'Sistema',
        keywords: ['admin'],
        allowedRoles: ['ADMIN'] as const,
      },
    ]
    expect(filterScreens(restricted, 'Solo Admin', 'WAREHOUSE')).toEqual([])
    expect(filterScreens(restricted, 'Solo Admin', 'ADMIN')).toHaveLength(1)
  })
})

describe('CommandSearch (Ctrl+K)', () => {
  it('abre desde CommandSearchTrigger, cumple ARIA combobox/listbox y devuelve el foco al cerrar con Esc', async () => {
    const user = userEvent.setup()
    renderHarness('ADIN', true)

    const trigger = screen.getByRole('button', { name: /buscar materiales o pantallas/i })
    await user.click(trigger)

    const dialog = await screen.findByRole('dialog', { name: /buscador rápido/i })
    expect(dialog).toHaveAttribute('aria-modal', 'true')

    const combobox = within(dialog).getByRole('combobox', { name: /buscar materiales o pantallas/i })
    expect(combobox).toHaveFocus()
    expect(combobox).toHaveAttribute('aria-expanded', 'true')
    expect(combobox).toHaveAttribute('aria-autocomplete', 'list')

    const listbox = within(dialog).getByRole('listbox')
    expect(combobox).toHaveAttribute('aria-controls', listbox.id)
    expect(within(listbox).getAllByRole('option').length).toBeGreaterThan(0)
    expect(combobox.getAttribute('aria-activedescendant')).toBeTruthy()

    fireEvent.keyDown(combobox, { key: 'Escape' })
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
    expect(trigger).toHaveFocus()
  })

  it('abre y cierra con Ctrl+K / Cmd+K y no se dispara al escribir en un input externo', async () => {
    renderHarness('ADIN', false)

    const externalInput = screen.getByLabelText('Campo externo')
    externalInput.focus()
    fireEvent.keyDown(externalInput, { key: 'k', ctrlKey: true })
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()

    externalInput.blur()
    fireEvent.keyDown(document, { key: 'k', ctrlKey: true })
    expect(await screen.findByRole('dialog')).toBeInTheDocument()

    fireEvent.keyDown(document, { key: 'k', metaKey: true })
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
  })

  it('no abre ni se monta cuando no hay sesión', () => {
    renderHarness(null, true)
    fireEvent.keyDown(document, { key: 'k', ctrlKey: true })
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
  })

  it('navega con ↑↓, Home/End y Enter hacia pantallas y materiales', async () => {
    const user = userEvent.setup()
    renderHarness('ADIN', true)

    await user.click(screen.getByRole('button', { name: /buscar materiales o pantallas/i }))
    const combobox = await screen.findByRole('combobox')

    // Navegación ↑↓ / End / Home
    fireEvent.keyDown(combobox, { key: 'End' })
    const options = screen.getAllByRole('option')
    expect(combobox).toHaveAttribute('aria-activedescendant', options[options.length - 1]!.id)

    fireEvent.keyDown(combobox, { key: 'Home' })
    expect(combobox).toHaveAttribute('aria-activedescendant', options[0]!.id)

    fireEvent.keyDown(combobox, { key: 'ArrowDown' })
    expect(combobox).toHaveAttribute('aria-activedescendant', options[1]!.id)

    // Escribir código de material y navegar con Enter
    await user.type(combobox, 'MAT-021')
    const matOption = await screen.findByText('Sello mecánico bomba P-101')
    const matRow = matOption.closest('[role="option"]')!
    expect(matRow.querySelector('[translate="no"]')).toHaveTextContent('MAT-021')

    fireEvent.keyDown(combobox, { key: 'Enter' })
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
    expect(screen.getByTestId('location')).toHaveTextContent('/materials/MAT-021')
  })

  it('navega a una pantalla al buscar su nombre y pulsar Enter', async () => {
    const user = userEvent.setup()
    renderHarness('WAREHOUSE', true)

    await user.click(screen.getByRole('button', { name: /buscar materiales o pantallas/i }))
    const combobox = await screen.findByRole('combobox')
    await user.type(combobox, 'abastecimiento')
    fireEvent.keyDown(combobox, { key: 'Enter' })

    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
    expect(screen.getByTestId('location')).toHaveTextContent('/procurement')
  })

  it('soporta datos peor-caso (nombres largos, cortos y tokens irrompibles)', async () => {
    demoStore.setDataset('worst')
    const user = userEvent.setup()
    renderHarness('ADIN', true)

    await user.click(screen.getByRole('button', { name: /buscar materiales o pantallas/i }))
    const combobox = await screen.findByRole('combobox')
    await user.type(combobox, 'MAT-10030')

    expect(
      await screen.findByText('SKF-NU2315-ECP-C3-HA3-ZZ-VA301-1234567890'),
    ).toBeInTheDocument()
    expect(screen.getByText('Jo')).toBeInTheDocument()
    expect(screen.getByText(/Cable de potencia armado/i)).toHaveAttribute('title')
  })
})
