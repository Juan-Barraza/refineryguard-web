import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { AppProviders } from '../../src/app/providers/AppProviders'
import { App } from '../../src/app/router/App'
import { demoControls, DEMO_SUMMARY, DEMO_TOTAL, demoStore } from '../../src/features/recommendations/demo'
import { ApiError } from '../../src/shared/errors/ApiError'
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

async function confirmWithReason(user: ReturnType<typeof userEvent.setup>, confirmName: RegExp, reason = 'Motivo de prueba') {
  const dialog = await screen.findByRole('dialog', {}, { timeout: 2000 }).catch(() => null)
  const scope = dialog ? within(dialog) : screen
  await user.type(scope.getByRole('textbox', { name: /motivo/i }), reason)
  await user.click(scope.getByRole('checkbox', { name: /revisé la evidencia/i }))
  await user.click(scope.getByRole('button', { name: confirmName }))
}

beforeEach(() => {
  window.sessionStorage.clear()
  demoStore.reset()
})

describe('datos demo', () => {
  it('el resumen fijo coincide con la lista generada y hay 100 recomendaciones', () => {
    expect(demoStore.summary()).toEqual(DEMO_SUMMARY)
    expect(Object.values(DEMO_SUMMARY)).toEqual([18, 6, 9, 4, 63])
    const all = demoStore.list({ page: 1, pageSize: 1000 })
    expect(all.total).toBe(DEMO_TOTAL)
    expect(all.summary.byAction).toEqual(DEMO_SUMMARY)
  })

  it('cubre los casos F01 (MAT-021 y MAT-005) y una cantidad null', () => {
    const mat021 = demoStore.get('REC-0142')
    expect(mat021.evidence.stockOnHand).toBe(0)
    expect(mat021.evidence.inTransit).toBe(3)
    const mat005 = demoStore.get('REC-0148')
    expect(mat005.action).toBe('NONE')
    expect(mat005.risk).toBe('low')
    expect(mat005.evidence).toMatchObject({ stockOnHand: 1, policy: { pp: 1, sm: 1 }, inTransit: 0 })
    expect(demoStore.list({ page: 1, pageSize: 1000 }).items.some((item) => item.quantity === null)).toBe(true)
  })

  it('el servidor simulado responde 403, 422 y 409 como Core', () => {
    const adin = { name: 'Ana Ríos', role: 'ADIN' as const }
    expect(() => demoStore.act('REC-0143', 'approve', { reason: 'x', version: 2 }, adin)).toThrow(ApiError) // sin validar
    expect(() => demoStore.act('REC-0142', 'approve', { reason: '  ', version: 3 }, adin)).toThrow(/motivo/i)
    expect(() => demoStore.act('REC-0142', 'approve', { reason: 'ok', version: 1 }, adin)).toThrow(ApiError)
  })

  it('validar, aprobar y deshacer cambian el estado y suben la versión', () => {
    const eng = { name: 'M. Gómez', role: 'ENGINEERING' as const }
    const adin = { name: 'Ana Ríos', role: 'ADIN' as const }
    const before = demoStore.get('REC-0143')
    const validated = demoStore.act('REC-0143', 'validate', { reason: 'ok', version: before.version }, eng)
    expect(validated.status).toBe('VALIDATED')
    expect(validated.version).toBe(before.version + 1)
    const approved = demoStore.act('REC-0143', 'approve', { reason: 'ok', version: validated.version }, adin)
    expect(approved.status).toBe('APPROVED')
    const undone = demoStore.undo('REC-0143')
    expect(undone.status).toBe('VALIDATED')
    expect(undone.version).toBe(approved.version + 1)
  })
})

describe('lista de recomendaciones', () => {
  it('muestra 7 filas, el total y el resumen por acción', async () => {
    renderAs('ADIN', '/recommendations')
    const table = await screen.findByRole('table', { name: 'Recomendaciones' })
    expect(within(table).getAllByRole('row')).toHaveLength(8) // encabezado + 7
    expect(screen.getByText('Mostrando 1–7 de 100')).toBeInTheDocument()
    const summary = screen.getByRole('region', { name: 'Resumen por acción' })
    expect(within(summary).getAllByRole('button').map((b) => b.textContent)).toEqual([
      '18Comprar', '6Acelerar', '9Revisar política', '4Revisar plan', '63Sin acción',
    ])
  })

  it('muestra «Sin evidencia» cuando la cantidad es null', async () => {
    renderAs('ADIN', '/recommendations')
    const row = (await screen.findByText('MAT-112')).closest('tr')!
    expect(within(row).getByText('Sin evidencia')).toBeInTheDocument()
  })

  it('el filtro de clase queda en la URL y filtra la tabla', async () => {
    const user = userEvent.setup()
    renderAs('ADIN', '/recommendations')
    await screen.findByRole('table', { name: 'Recomendaciones' })
    await user.click(within(screen.getByRole('group', { name: 'Clase de material' })).getByRole('button', { name: 'B' }))
    await waitFor(() => expect(window.location.search).toContain('class=B'))
    const table = await screen.findByRole('table', { name: 'Recomendaciones' })
    const rows = within(table).getAllByRole('row').slice(1)
    expect(rows.length).toBeGreaterThan(0)
    rows.forEach((row) => expect(within(row).getAllByRole('cell')[1]).toHaveTextContent('B'))
  })

  it('una búsqueda sin coincidencias muestra el estado de filtrado con «Limpiar filtros»', async () => {
    const user = userEvent.setup()
    renderAs('ADIN', '/recommendations')
    await screen.findByRole('table', { name: 'Recomendaciones' })
    await user.type(screen.getByRole('searchbox'), 'zzzz-no-existe')
    expect(await screen.findByText('Sin coincidencias')).toBeInTheDocument()
    expect(screen.getByText(/zzzz-no-existe/)).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Limpiar filtros' }))
    expect(await screen.findByRole('table', { name: 'Recomendaciones' })).toBeInTheDocument()
  })

  it('las flechas mueven el foco entre filas y Enter abre el detalle', async () => {
    const user = userEvent.setup()
    renderAs('ADIN', '/recommendations')
    const table = await screen.findByRole('table', { name: 'Recomendaciones' })
    const rows = within(table).getAllByRole('row').slice(1)
    rows[0]!.focus()
    await user.keyboard('{ArrowDown}')
    expect(rows[1]).toHaveFocus()
    await user.keyboard('{Enter}')
    expect(await screen.findByRole('heading', { level: 1, name: /MAT-047|Comprar/ })).toBeInTheDocument()
    expect(window.location.pathname).toBe('/recommendations/REC-0143')
  })
})

describe('detalle y permisos por rol', () => {
  it('ADIN no ve «Validar» y aprueba REC-0142 con motivo → «Aprobada por ti»', async () => {
    const user = userEvent.setup()
    renderAs('ADIN', '/recommendations/REC-0142')
    await screen.findByRole('heading', { level: 1, name: 'Acelerar OC-4471 para MAT-021' })
    expect(screen.queryByRole('button', { name: 'Validar' })).not.toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Aprobar' }))
    await confirmWithReason(user, /confirmar aprobación/i)
    expect(await screen.findByText(/aprobada por ti/i)).toBeInTheDocument()
    expect(screen.getByText(/Aprobaste REC-0142/)).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Deshacer' })).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Aprobar' })).not.toBeInTheDocument()
  })

  it('«Confirmar» dice qué falta (motivo, casilla), lleva el foco al primero y no envía', async () => {
    const user = userEvent.setup()
    const act = vi.spyOn(demoStore, 'act')
    renderAs('ADIN', '/recommendations/REC-0142')
    await user.click(await screen.findByRole('button', { name: 'Aprobar' }))
    const confirm = await screen.findByRole('button', { name: /confirmar aprobación/i })
    expect(confirm).toBeEnabled()
    const reason = screen.getByRole('textbox', { name: /motivo/i })

    await user.click(confirm)
    expect(await screen.findByText('Escribe el motivo: queda en la auditoría.')).toBeInTheDocument()
    expect(screen.getByText('Confirma que revisaste la evidencia.')).toBeInTheDocument()
    expect(reason).toHaveAttribute('aria-invalid', 'true')
    expect(reason).toHaveFocus()

    await user.type(reason, 'Motivo')
    expect(screen.queryByText('Escribe el motivo: queda en la auditoría.')).not.toBeInTheDocument()
    expect(reason).toHaveValue('Motivo')
    await user.click(confirm)
    const check = screen.getByRole('checkbox', { name: /revisé la evidencia/i })
    expect(check).toHaveFocus()
    expect(act).not.toHaveBeenCalled()

    await user.click(check)
    expect(screen.queryByText('Confirma que revisaste la evidencia.')).not.toBeInTheDocument()
    act.mockRestore()
  })

  it('ADIN no puede aprobar una recomendación sin validar', async () => {
    renderAs('ADIN', '/recommendations/REC-0143')
    const approve = await screen.findByRole('button', { name: 'Aprobar' })
    expect(approve).toBeDisabled()
    expect(screen.getByText('Pendiente de validación de Ingeniería.')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Validar' })).not.toBeInTheDocument()
  })

  it('Ingeniería valida y luego ADIN aprueba la misma recomendación', async () => {
    const user = userEvent.setup()
    const first = renderAs('ENGINEERING', '/recommendations/REC-0143')
    await screen.findByRole('heading', { level: 1 })
    expect(screen.queryByRole('button', { name: 'Aprobar' })).not.toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Validar' }))
    await confirmWithReason(user, /confirmar validación/i)
    expect(await screen.findByText(/validada por ti/i)).toBeInTheDocument()
    first.unmount()

    renderAs('ADIN', '/recommendations/REC-0143')
    const approve = await screen.findByRole('button', { name: 'Aprobar' })
    expect(approve).toBeEnabled()
    await user.click(approve)
    await confirmWithReason(user, /confirmar aprobación/i)
    expect(await screen.findByText(/aprobada por ti/i)).toBeInTheDocument()
  })

  it('Ingeniería no ve «Aprobar» ni siquiera en una recomendación validada', async () => {
    renderAs('ENGINEERING', '/recommendations/REC-0142')
    await screen.findByRole('heading', { level: 1 })
    expect(screen.queryByRole('button', { name: 'Aprobar' })).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Validar' })).not.toBeInTheDocument()
  })

  it('WAREHOUSE solo consulta: aviso de rol y ninguna acción', async () => {
    renderAs('WAREHOUSE', '/recommendations/REC-0142')
    await screen.findByRole('heading', { level: 1 })
    expect(screen.getByText(/puede consultar esta recomendación, pero no aprobarla/i)).toBeInTheDocument()
    for (const name of ['Aprobar', 'Validar', 'Rechazar']) {
      expect(screen.queryByRole('button', { name })).not.toBeInTheDocument()
    }
  })

  it('AUDITOR ve la franja de solo lectura y el registro, sin botones de escritura', async () => {
    renderAs('AUDITOR', '/recommendations/REC-0142')
    await screen.findByRole('heading', { level: 1 })
    expect(screen.getByText('Modo solo lectura · Auditoría')).toBeInTheDocument()
    expect(screen.getByRole('heading', { name: 'Registro de auditoría' })).toBeInTheDocument()
    for (const name of ['Aprobar', 'Validar', 'Rechazar']) {
      expect(screen.queryByRole('button', { name })).not.toBeInTheDocument()
    }
  })

  it('un 409 avisa de la versión vigente y ofrece recargarla', async () => {
    const user = userEvent.setup()
    demoControls.conflictNext = true
    renderAs('ADIN', '/recommendations/REC-0142')
    await user.click(await screen.findByRole('button', { name: 'Aprobar' }))
    await confirmWithReason(user, /confirmar aprobación/i)
    const alert = await screen.findByRole('alert')
    expect(alert).toHaveTextContent('Esta recomendación cambió')
    expect(within(alert).getByRole('button', { name: 'Ver versión v4' })).toBeInTheDocument()
  })

  it('una recomendación inexistente muestra 404 con salida', async () => {
    renderAs('ADIN', '/recommendations/REC-9999')
    expect(await screen.findByText('No encontramos REC-9999')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Volver a recomendaciones' })).toBeInTheDocument()
  })

  it('el gráfico tiene alternativa textual con los mismos datos', async () => {
    renderAs('ADIN', '/recommendations/REC-0142')
    const table = await screen.findByRole('table', { name: /stock proyectado por fecha/i })
    expect(within(table).getAllByRole('row').length).toBeGreaterThan(2)
    expect(screen.getAllByText(/8 días sin cobertura/).length).toBeGreaterThan(0)
  })
})

describe('DemoDataToggle', () => {
  it('se oculta sin ?dev=1 y se muestra con ?dev=1', async () => {
    const first = renderAs('ADIN', '/recommendations')
    await screen.findByRole('table', { name: 'Recomendaciones' })
    expect(screen.queryByRole('group', { name: 'Datos de prueba (solo desarrollo)' })).not.toBeInTheDocument()
    first.unmount()

    renderAs('ADIN', '/recommendations?dev=1')
    await screen.findByRole('table', { name: 'Recomendaciones' })
    expect(screen.getByRole('group', { name: 'Datos de prueba (solo desarrollo)' })).toBeInTheDocument()
  })
})
