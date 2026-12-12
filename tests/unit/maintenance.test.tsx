import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { AppProviders } from '../../src/app/providers/AppProviders'
import { App } from '../../src/app/router/App'
import { demoDashboard as DASHBOARD_DEMO } from '../../src/features/dashboard/demo'
import { maintenanceDemo } from '../../src/features/maintenance/demo'
import { MASTER_MATERIALS } from '../../src/features/materials/master'
import { purchaseOrdersDemo } from '../../src/features/purchase-orders/demo'
import { demoStore } from '../../src/features/recommendations/demo'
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
  maintenanceDemo.reset()
})

describe('datos demo de planes', () => {
  const plans = () => maintenanceDemo.all()

  it('hay 23 planes abiertos y 5 en riesgo, igual que el dashboard', () => {
    const dashboard = DASHBOARD_DEMO.maintenancePlansAtRisk
    expect(plans()).toHaveLength(dashboard.total)
    expect(plans().filter((plan) => plan.status === 'AT_RISK')).toHaveLength(dashboard.atRisk)
    expect(dashboard).toMatchObject({ atRisk: 5, total: 23 })
  })

  it('el resumen es 46 / 31 / 9 / 6 y planificado = reservado + tránsito a tiempo + faltante', () => {
    const { kpis } = maintenanceDemo.calendar('2026-10-01', '2027-04-30')
    expect(kpis).toEqual({ planned: 46, reserved: 31, transitOnTime: 9, shortfall: 6 })
    expect(kpis.reserved + kpis.transitOnTime + kpis.shortfall).toBe(kpis.planned)
  })

  it('diciembre muestra exactamente los cuatro planes del diseño y ningún otro', () => {
    const december = maintenanceDemo.calendar('2026-12-01', '2026-12-31').plans.map((plan) => plan.id)
    expect(december).toEqual(['D-2305', 'D-2291', 'D-2310', 'E-0412'])
    const d2291 = plans().find((plan) => plan.id === 'D-2291')!
    expect([d2291.requiredDate, d2291.purchaseDeadline, d2291.deadlineState, d2291.status]).toEqual(['2026-12-20', '2026-12-05', 'OVERDUE', 'AT_RISK'])
    expect(d2291.firstShortfall).toEqual({ materialCode: 'MAT-021', quantity: 3, unit: 'UND' })
    const e0412 = plans().find((plan) => plan.id === 'E-0412')!
    expect(e0412.status).toBe('COVERED_BY_TRANSIT')
  })

  it('cada línea cuadra: reservado + tránsito a tiempo + falta = plan, y las reservas nunca pasan del stock físico', () => {
    const reservedByMaterial = new Map<string, number>()
    for (const plan of plans()) {
      for (const line of plan.lines) {
        const onTime = line.transitLate ? 0 : line.inTransit
        expect(line.reserved + onTime + line.shortfall, `${plan.id} ${line.materialCode}`).toBe(line.planned)
        reservedByMaterial.set(line.materialCode, (reservedByMaterial.get(line.materialCode) ?? 0) + line.reserved)
      }
    }
    for (const [code, reserved] of reservedByMaterial) {
      const material = MASTER_MATERIALS.find((m) => m.code === code)!
      expect(reserved, code).toBeLessThanOrEqual(material.stockOnHand)
    }
  })

  it('D-2291 trae las líneas del diseño; el tránsito tardío cuenta como falta', () => {
    const lines = maintenanceDemo.get('D-2291').lines
    expect(lines.map((l) => [l.materialCode, l.planned, l.reserved, l.inTransit, l.shortfall])).toEqual([
      ['MAT-021', 3, 0, 3, 3], ['MAT-033', 1, 1, 0, 0], ['MAT-140', 2, 0, 2, 2], ['MAT-005', 4, 1, 0, 3],
    ])
    expect(lines.filter((l) => l.transitLate).map((l) => l.transitEta)).toEqual(['2026-12-28', '2027-01-12'])
  })

  it('todo planRef del maestro de materiales existe como plan', () => {
    const ids = new Set(plans().map((plan) => plan.id))
    const refs = MASTER_MATERIALS.map((m) => m.planRef).filter((ref): ref is string => Boolean(ref))
    expect(refs.length).toBeGreaterThanOrEqual(3)
    for (const ref of refs) expect(ids.has(ref), ref).toBe(true)
  })

  it('cancelar D-2305: solo MAINTENANCE y ADIN, motivo obligatorio y el resumen se recalcula', () => {
    expect(() => maintenanceDemo.cancel('D-2305', 'motivo', 'WAREHOUSE')).toThrow()
    expect(() => maintenanceDemo.cancel('D-2305', '   ', 'ADIN')).toThrow()
    const cancelled = maintenanceDemo.cancel('D-2305', 'Cambio de alcance', 'MAINTENANCE')
    expect(cancelled.status).toBe('CANCELLED')
    expect(maintenanceDemo.calendar('2026-12-01', '2026-12-31').kpis).toEqual({ planned: 44, reserved: 29, transitOnTime: 9, shortfall: 6 })
    maintenanceDemo.undo('D-2305')
    expect(maintenanceDemo.get('D-2305').status).toBe('COVERED')
  })
})

describe('pantalla de planes D/E', () => {
  it('abre con D-2291 elegido: «3*», «2*» en MAT-140 y la nota de las dos ETA', async () => {
    renderAs('ADIN', '/maintenance')
    expect(await screen.findByRole('heading', { name: 'Plan D-2291 · Parada bomba P-101' })).toBeInTheDocument()
    const table = screen.getByRole('table', { name: 'Materiales del plan D-2291' })
    expect(within(table).getByRole('row', { name: /MAT-021/ }).textContent).toContain('3*')
    expect(within(table).getByRole('row', { name: /MAT-140/ }).textContent).toContain('2*')
    expect(screen.getByText(/Llega después de la fecha requerida \(MAT-021 ETA 28 dic · MAT-140 ETA 12 ene\)/)).toBeInTheDocument()
    expect(screen.getByLabelText(/Resumen de líneas/).textContent).toMatch(/46.*31.*9.*6/)
  })

  it('cancelar D-2305 en dos pasos: impacto, motivo obligatorio (se explica en línea), un solo envío y resumen actualizado', async () => {
    const user = userEvent.setup()
    const cancel = vi.spyOn(maintenanceDemo, 'cancel')
    renderAs('ADIN', '/maintenance?plan=D-2305')
    await user.click(await screen.findByRole('button', { name: 'Cancelar plan' }))

    const impact = await screen.findByRole('region', { name: /Cancelar el plan/ })
    expect(within(impact).getByText('OC-4388')).toBeInTheDocument()
    expect(within(impact).getByText(/MAT-061, MAT-112/)).toBeInTheDocument()
    expect(within(impact).getByText('REC-0144')).toBeInTheDocument()

    await user.click(within(impact).getByRole('button', { name: 'Cancelar plan (motivo)' }))
    const dialog = await screen.findByRole('dialog')
    const confirm = within(dialog).getByRole('button', { name: 'Cancelar plan' })
    expect(confirm).toBeEnabled()
    await user.click(confirm)
    expect(await within(dialog).findByText('Escribe el motivo: queda en la auditoría.')).toBeInTheDocument()
    expect(cancel).not.toHaveBeenCalled()
    await user.type(within(dialog).getByLabelText('Motivo (obligatorio)'), 'Cambio de alcance')
    await user.dblClick(confirm)

    expect(await screen.findByText('Plan D-2305 cancelado.', { selector: '.toast__message' })).toBeInTheDocument()
    expect(cancel).toHaveBeenCalledTimes(1)
    await waitFor(() => expect(screen.getByLabelText(/Resumen de líneas/).textContent).toMatch(/44.*29.*9.*6/))
    expect((await screen.findAllByText('Cancelado')).length).toBeGreaterThan(0)
    expect(screen.queryByRole('button', { name: 'Cancelar plan' })).not.toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: 'Deshacer' }))
    await waitFor(() => expect(screen.getByLabelText(/Resumen de líneas/).textContent).toMatch(/46.*31/))
    cancel.mockRestore()
  })

  it('«Mantener plan» cierra el impacto sin cancelar nada', async () => {
    const user = userEvent.setup()
    const cancel = vi.spyOn(maintenanceDemo, 'cancel')
    renderAs('MAINTENANCE', '/maintenance?plan=D-2305')
    await user.click(await screen.findByRole('button', { name: 'Cancelar plan' }))
    await user.click(await screen.findByRole('button', { name: 'Mantener plan' }))
    await waitFor(() => expect(screen.queryByRole('button', { name: 'Mantener plan' })).not.toBeInTheDocument())
    expect(cancel).not.toHaveBeenCalled()
    cancel.mockRestore()
  })

  it.each<[Role, boolean]>([
    ['MAINTENANCE', true], ['ADIN', true], ['WAREHOUSE', false], ['AUDITOR', false], ['ENGINEERING', false], ['PROCUREMENT', false],
  ])('%s: botón «Cancelar plan» visible = %s', async (role, visible) => {
    renderAs(role, '/maintenance?plan=D-2305')
    expect(await screen.findByRole('heading', { name: /Plan D-2305/ })).toBeInTheDocument()
    expect(Boolean(screen.queryByRole('button', { name: 'Cancelar plan' }))).toBe(visible)
  })

  it('un plan que no existe avisa dentro de la tarjeta y el calendario sigue visible', async () => {
    renderAs('ADIN', '/maintenance?plan=D-0000')
    expect(await screen.findByText(/No encontramos el plan D-0000/)).toBeInTheDocument()
    expect(screen.getByRole('table', { name: /Calendario/i })).toBeInTheDocument()
  })

  it('el código de plan en Materiales enlaza a /maintenance?plan=', async () => {
    renderAs('ADIN', '/materials?q=MAT-140')
    const link = await screen.findByRole('link', { name: 'Plan D-2291' })
    expect(link).toHaveAttribute('href', '/maintenance?plan=D-2291')
  })
})
