import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { AppProviders } from '../../src/app/providers/AppProviders'
import { App } from '../../src/app/router/App'
import { assistantDemo, demoAssistant, findCode } from '../../src/features/assistant/demo'
import { contextFromLocation, pathForTarget, searchWithAssistant, searchWithoutAssistant } from '../../src/features/assistant/links'
import { maintenanceDemo } from '../../src/features/maintenance/demo'
import { materialsDemo } from '../../src/features/materials/demo'
import { purchaseOrdersDemo } from '../../src/features/purchase-orders/demo'
import { demoStore } from '../../src/features/recommendations/demo'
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

const Q1 = '¿Por qué hay que acelerar MAT-021 y qué pasa si no lo hacemos?'

beforeEach(() => {
  window.sessionStorage.clear()
  demoStore.reset()
  purchaseOrdersDemo.reset()
  maintenanceDemo.reset()
  demoAssistant.engine = 'LLM'
  demoAssistant.delayMs = [0, 0]
})

afterEach(() => {
  vi.restoreAllMocks()
})

describe('links del asistente', () => {
  it('traduce cada destino a su ruta y rechaza lo desconocido', () => {
    expect(pathForTarget({ kind: 'MATERIAL', ref: 'MAT-021' })).toBe('/materials/MAT-021')
    expect(pathForTarget({ kind: 'RECOMMENDATION', ref: 'REC-0142' })).toBe('/recommendations/REC-0142')
    expect(pathForTarget({ kind: 'PURCHASE_ORDER', ref: 'OC-4471' })).toBe('/purchase-orders/OC-4471')
    expect(pathForTarget({ kind: 'PLAN', ref: 'D-2291' })).toBe('/maintenance?plan=D-2291')
    expect(pathForTarget({ kind: 'SUPPLIER', ref: 'sup-1' })).toBe('/purchase-orders?view=list&supplier=sup-1')
    expect(pathForTarget({ kind: 'MATERIAL', ref: '  ' })).toBeNull()
    expect(pathForTarget({ kind: 'URL' as never, ref: 'https://evil.example' })).toBeNull()
    expect(pathForTarget({ kind: 'MATERIAL', ref: 'a/b?c' })).toBe('/materials/a%2Fb%3Fc')
  })

  it('saca el contexto de los detalles y de un plan abierto', () => {
    expect(contextFromLocation('/materials/MAT-021', '')).toEqual({
      target: { kind: 'MATERIAL', ref: 'MAT-021' },
      suggestion: '¿Qué riesgo tiene MAT-021?',
    })
    expect(contextFromLocation('/recommendations/REC-0142', '')?.target).toEqual({ kind: 'RECOMMENDATION', ref: 'REC-0142' })
    expect(contextFromLocation('/purchase-orders/OC-4471', '')?.target).toEqual({ kind: 'PURCHASE_ORDER', ref: 'OC-4471' })
    expect(contextFromLocation('/maintenance', '?plan=D-2291&view=list')?.target).toEqual({ kind: 'PLAN', ref: 'D-2291' })
    expect(contextFromLocation('/maintenance', '?view=list')).toBeNull()
    expect(contextFromLocation('/materials', '')).toBeNull()
    expect(contextFromLocation('/dashboard', '')).toBeNull()
  })

  it('añade y quita el parámetro del panel conservando los filtros', () => {
    expect(searchWithAssistant('?class=B&q=bomba')).toBe('?class=B&q=bomba&asistente=1')
    expect(searchWithoutAssistant('?class=B&asistente=1&q=bomba')).toBe('?class=B&q=bomba')
    expect(searchWithoutAssistant('?asistente=1')).toBe('')
  })
})

describe('respuestas demo del asistente', () => {
  it('encuentra el primer código de la pregunta', () => {
    expect(findCode('¿Qué pasa con mat-021 y OC-4471?')).toEqual({ code: 'MAT-021', kind: 'MATERIAL' })
    expect(findCode('plan D-2291')).toEqual({ code: 'D-2291', kind: 'PLAN' })
    expect(findCode('plan E-0412')).toEqual({ code: 'E-0412', kind: 'PLAN' })
    expect(findCode('orden OC-4471')).toEqual({ code: 'OC-4471', kind: 'PURCHASE_ORDER' })
    expect(findCode('REC-0142')).toEqual({ code: 'REC-0142', kind: 'RECOMMENDATION' })
    expect(findCode('hola, ¿qué tal?')).toBeNull()
  })

  it('la respuesta del Figma coincide con los datos de las pantallas', async () => {
    const material = materialsDemo.get('MAT-021')
    const order = material.openOrders.find((o) => o.id === 'OC-4471')!
    const plan = maintenanceDemo.get('D-2291')
    expect(material.stockOnHand).toBe(0)
    expect([order.quantity, order.unit, order.eta]).toEqual([3, 'UND', '2026-12-28'])
    expect(plan.requiredDate).toBe('2026-12-20')
    // 28 dic − 20 dic = 8 días sin repuesto
    expect(Number(order.eta!.slice(8)) - Number(plan.requiredDate.slice(8))).toBe(8)
    expect(purchaseOrdersDemo.get('OC-4471').revisedEta).toBe('2026-12-28')
    expect(demoStore.get('REC-0142').materialCode).toBe('MAT-021')

    const answer = await assistantDemo.chat({ question: Q1 })
    expect(answer.engine).toBe('LLM')
    expect(answer.summary).toHaveLength(2)
    expect(answer.summary[0]).toContain('0 unidades')
    expect(answer.summary[0]).toContain('28 de diciembre')
    expect(answer.summary[1]).toContain('8 días')
    expect(answer.evidence.map((e) => e.id)).toEqual(['EV-881', 'EV-886', 'OC-4471', 'D-2291', 'REC-0142'])
    expect(answer.actions).toEqual([{ kind: 'OPEN', label: 'Abrir REC-0142', target: { kind: 'RECOMMENDATION', ref: 'REC-0142' } }])
    // Todo destino de la respuesta existe en las demos.
    for (const item of [...answer.evidence, ...answer.actions]) expect(pathForTarget(item.target), item.target.ref).not.toBeNull()
  })

  it('la plantilla de un material dice el mismo stock y la misma ETA que su detalle', async () => {
    const material = materialsDemo.get('MAT-021')
    const answer = await assistantDemo.chat({ question: '¿Cómo está MAT-021?' })
    expect(answer.summary[0]).toContain('stock físico 0')
    expect(answer.summary[0]).toContain(`${material.inTransit}`)
    expect(answer.summary[0]).toContain(material.inTransitRef!)
    expect(answer.summary[0]).toContain('28 dic')
    expect(answer.evidence.map((e) => e.id)).toContain('REC-0142')
  })

  it('las órdenes atrasadas salen del tablero, en su orden', async () => {
    const late = purchaseOrdersDemo
      .board()
      .columns.flatMap((c) => c.items)
      .filter((i) => i.status === 'LATE')
      .map((i) => i.id)
    expect(late.length).toBeGreaterThan(0)
    const answer = await assistantDemo.chat({ question: '¿Qué órdenes vienen atrasadas?' })
    expect(answer.evidence.map((e) => e.id)).toEqual(late.slice(0, 12))
  })

  it('el plan D-2291 nombra su faltante y el tránsito que llega tarde', async () => {
    const answer = await assistantDemo.chat({ question: '¿Qué le falta al plan D-2291?' })
    const text = answer.summary.join(' ')
    expect(text).toContain('MAT-021')
    expect(text).toContain('MAT-140*')
    expect(text).toContain('12 ene')
    expect(answer.actions[0]!.label).toBe('Abrir plan D-2291')
  })

  it('un código inexistente y una pregunta sin código no inventan nada', async () => {
    const missing = await assistantDemo.chat({ question: '¿Qué pasa con MAT-999?' })
    expect(missing.summary).toEqual(['No encontré MAT-999 en los datos de Core.'])
    expect(missing.evidence).toEqual([])
    expect(missing.actions).toEqual([])
    const none = await assistantDemo.chat({ question: 'hola' })
    expect(none.summary[0]).toContain('necesito un material, una orden o un plan')
    expect(none.evidence).toEqual([])
  })

  it('sin LLM responde con la explicación de reglas y los mismos destinos', async () => {
    demoAssistant.engine = 'RULES'
    const answer = await assistantDemo.chat({ question: Q1 })
    expect(answer.engine).toBe('RULES')
    expect(answer.summary).toEqual(['Stock 0 y ETA posterior a la fecha requerida → Acelerar.'])
    expect(answer.evidence).toHaveLength(5)
  })
})

describe('panel del asistente', () => {
  it('abre desde el botón flotante, muestra el saludo y la sugerencia del contexto, y se cierra con Esc', async () => {
    const user = userEvent.setup()
    renderAs('ADIN', '/materials/MAT-021')
    await screen.findByRole('heading', { name: 'Sello mecánico bomba P-101' })

    await user.click(screen.getByRole('link', { name: /pregúntale a previa/i }))
    const dialog = await screen.findByRole('dialog', { name: 'Asistente PrevIA' })
    expect(window.location.search).toBe('?asistente=1')
    const suggestions = within(dialog).getAllByRole('button').filter((b) => b.className.includes('suggestion'))
    expect(suggestions).toHaveLength(3)
    expect(suggestions[0]).toHaveTextContent('¿Qué riesgo tiene MAT-021?')

    fireEvent.keyDown(dialog, { key: 'Escape' })
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
    expect(window.location.search).toBe('')
    expect(window.location.pathname).toBe('/materials/MAT-021')
  })

  it('/assistant redirige al panel abierto sobre el Inicio', async () => {
    renderAs('ADIN', '/assistant')
    expect(await screen.findByRole('dialog', { name: 'Asistente PrevIA' })).toBeInTheDocument()
    expect(window.location.pathname).toBe('/dashboard')
    expect(window.location.search).toBe('?asistente=1')
  })

  it('✕ cierra y conserva los filtros de la pantalla de fondo', async () => {
    const user = userEvent.setup()
    renderAs('ADIN', '/materials?class=B&q=bomba')
    await screen.findByRole('heading', { name: /materiales/i, level: 1 })
    await user.click(screen.getByRole('link', { name: /pregúntale a previa/i }))
    await screen.findByRole('dialog')
    expect(new URLSearchParams(window.location.search).get('class')).toBe('B')
    expect(new URLSearchParams(window.location.search).get('asistente')).toBe('1')

    await user.click(screen.getByRole('button', { name: 'Cerrar asistente' }))
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
    const params = new URLSearchParams(window.location.search)
    expect(params.get('class')).toBe('B')
    expect(params.get('q')).toBe('bomba')
    expect(params.has('asistente')).toBe(false)
  })

  it('«Atrás» cierra el panel', async () => {
    const user = userEvent.setup()
    renderAs('ADIN', '/dashboard')
    await screen.findByRole('heading', { name: 'Prioridades del día' })
    await user.click(screen.getByRole('link', { name: /pregúntale a previa/i }))
    await screen.findByRole('dialog')
    window.history.back()
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
    expect(window.location.search).toBe('')
  })

  it('pregunta 1: resumen, 5 fichas con su enlace y «Abrir REC-0142»', async () => {
    const user = userEvent.setup()
    renderAs('ADIN', '/assistant')
    const dialog = await screen.findByRole('dialog')
    await user.click(within(dialog).getByRole('button', { name: new RegExp(Q1.slice(0, 20)) }))

    expect(await within(dialog).findByText(/0 unidades en bodega/)).toBeInTheDocument()
    expect(within(dialog).getByText(Q1)).toBeInTheDocument()
    const evidence = within(dialog).getByRole('region', { name: 'Evidencia' })
    const links = within(evidence).getAllByRole('link')
    expect(links.map((l) => l.getAttribute('href'))).toEqual([
      '/materials/MAT-021',
      '/purchase-orders/OC-4471',
      '/purchase-orders/OC-4471',
      '/maintenance?plan=D-2291',
      '/recommendations/REC-0142',
    ])
    expect(within(dialog).getByRole('link', { name: 'Abrir REC-0142' })).toHaveAttribute('href', '/recommendations/REC-0142')
    expect(within(dialog).getByText('LLM en línea')).toBeInTheDocument()
    expect(within(dialog).getByRole('button', { name: 'Copiar resumen' })).toBeInTheDocument()
  })

  it('una ficha lleva a su pantalla y cierra el panel; la conversación sigue al volver', async () => {
    const user = userEvent.setup()
    renderAs('ADIN', '/assistant')
    const dialog = await screen.findByRole('dialog')
    await user.click(within(dialog).getByRole('button', { name: new RegExp(Q1.slice(0, 20)) }))
    await within(dialog).findByText(/0 unidades en bodega/)

    await user.click(within(dialog).getByRole('link', { name: /OC-4471 Orden/ }))
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
    expect(window.location.pathname).toBe('/purchase-orders/OC-4471')
    expect(window.location.search).toBe('')

    await user.click(screen.getByRole('link', { name: /pregúntale a previa/i }))
    const again = await screen.findByRole('dialog')
    expect(within(again).getByText(Q1)).toBeInTheDocument()
    expect(within(again).getByText(/0 unidades en bodega/)).toBeInTheDocument()
  })

  it('un solo envío a la vez: mientras espera no se puede enviar otra pregunta', async () => {
    demoAssistant.delayMs = [500, 500]
    const user = userEvent.setup()
    const chat = vi.spyOn(assistantDemo, 'chat')
    renderAs('ADIN', '/assistant')
    const dialog = await screen.findByRole('dialog')
    const field = within(dialog).getByRole('textbox', { name: 'Tu pregunta' })

    await user.type(field, 'MAT-021{Enter}')
    expect(within(dialog).getByText('Buscando evidencia…')).toBeInTheDocument()
    await user.type(field, 'otra pregunta')
    expect(within(dialog).getByRole('button', { name: 'Enviar pregunta' })).toBeDisabled()
    await user.keyboard('{Enter}')
    await within(dialog).findAllByText(/stock físico/)
    expect(chat).toHaveBeenCalledTimes(1)
  })

  it('cerrar el panel mientras espera cancela la petición', async () => {
    demoAssistant.delayMs = [400, 400]
    const user = userEvent.setup()
    const chat = vi.spyOn(assistantDemo, 'chat')
    renderAs('ADIN', '/assistant')
    const dialog = await screen.findByRole('dialog')
    await user.type(within(dialog).getByRole('textbox', { name: 'Tu pregunta' }), 'MAT-021{Enter}')
    await within(dialog).findByText('Buscando evidencia…')

    await user.click(within(dialog).getByRole('button', { name: 'Cerrar asistente' }))
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
    const signal = chat.mock.calls[0]![1]!
    expect(signal.aborted).toBe(true)

    await user.click(screen.getByRole('link', { name: /pregúntale a previa/i }))
    const again = await screen.findByRole('dialog')
    expect(await within(again).findByText('Pregunta cancelada')).toBeInTheDocument()
    expect(within(again).getByRole('button', { name: 'Reintentar' })).toBeEnabled()
  })

  it('sin LLM: chip ámbar, antetítulo de reglas y nota', async () => {
    demoAssistant.engine = 'RULES'
    const user = userEvent.setup()
    renderAs('ADIN', '/assistant')
    const dialog = await screen.findByRole('dialog')
    expect(await within(dialog).findByText('Sin LLM · reglas de Core')).toBeInTheDocument()
    await user.click(within(dialog).getByRole('button', { name: new RegExp(Q1.slice(0, 20)) }))
    expect(await within(dialog).findByText('Explicación de reglas · sin LLM')).toBeInTheDocument()
    expect(within(dialog).getByText('Stock 0 y ETA posterior a la fecha requerida → Acelerar.')).toBeInTheDocument()
    expect(within(dialog).getByText(/El asistente de lenguaje no está disponible/)).toBeInTheDocument()
    expect(within(dialog).getAllByRole('link').length).toBeGreaterThanOrEqual(6)
  })

  it('503: tarjeta con «Reintentar» que reenvía la misma pregunta', async () => {
    demoAssistant.engine = 'DOWN'
    const user = userEvent.setup()
    renderAs('ADIN', '/assistant')
    const dialog = await screen.findByRole('dialog')
    expect(await within(dialog).findByText('Asistente no disponible')).toBeInTheDocument()

    await user.type(within(dialog).getByRole('textbox', { name: 'Tu pregunta' }), 'MAT-021{Enter}')
    expect(await within(dialog).findByText('El asistente no responde')).toBeInTheDocument()

    demoAssistant.engine = 'LLM'
    await user.click(within(dialog).getByRole('button', { name: 'Reintentar' }))
    expect(await within(dialog).findByText(/stock físico 0/)).toBeInTheDocument()
    expect(within(dialog).getAllByText('MAT-021').length).toBeGreaterThan(0)
    expect(within(dialog).queryByText('El asistente no responde')).not.toBeInTheDocument()
  })

  it('429: avisa y deja reintentar', async () => {
    vi.spyOn(assistantDemo, 'chat').mockRejectedValueOnce(new ApiError(429))
    const user = userEvent.setup()
    renderAs('ADIN', '/assistant')
    const dialog = await screen.findByRole('dialog')
    await user.type(within(dialog).getByRole('textbox', { name: 'Tu pregunta' }), 'MAT-021{Enter}')
    expect(await within(dialog).findByText('Muchas preguntas seguidas')).toBeInTheDocument()
    expect(within(dialog).getByRole('button', { name: 'Reintentar' })).toBeInTheDocument()
  })

  it('422: la pregunta vuelve al campo con el mensaje y el foco', async () => {
    vi.spyOn(assistantDemo, 'chat').mockRejectedValueOnce(new ApiError(422, 'Máximo 500 caracteres.', { fields: { question: 'Máximo 500 caracteres.' } }))
    const user = userEvent.setup()
    renderAs('ADIN', '/assistant')
    const dialog = await screen.findByRole('dialog')
    const field = within(dialog).getByRole('textbox', { name: 'Tu pregunta' })
    await user.type(field, 'MAT-021{Enter}')

    expect(await within(dialog).findByRole('alert')).toHaveTextContent('Máximo 500 caracteres.')
    expect(field).toHaveValue('MAT-021')
    expect(field).toHaveFocus()
    expect(within(dialog).queryByText('Buscando evidencia…')).not.toBeInTheDocument()
  })

  it('sin evidencia: no hay bloque «Evidencia» ni acción principal, pero sí «Copiar resumen» y sugerencias', async () => {
    const user = userEvent.setup()
    renderAs('ADIN', '/assistant')
    const dialog = await screen.findByRole('dialog')
    await user.type(within(dialog).getByRole('textbox', { name: 'Tu pregunta' }), 'hola{Enter}')
    expect(await within(dialog).findByText(/necesito un material, una orden o un plan/)).toBeInTheDocument()
    expect(within(dialog).queryByRole('region', { name: 'Evidencia' })).not.toBeInTheDocument()
    expect(within(dialog).queryByRole('link', { name: /^Abrir/ })).not.toBeInTheDocument()
    expect(within(dialog).getByRole('button', { name: 'Copiar resumen' })).toBeInTheDocument()
    expect(within(dialog).getByText('Prueba con')).toBeInTheDocument()
  })

  it('el texto de una respuesta se ve tal cual: ni HTML ni markdown ni enlaces externos', async () => {
    vi.spyOn(assistantDemo, 'chat').mockResolvedValueOnce({
      id: 'ANS-1',
      engine: 'LLM',
      summary: ['<b>negrita</b> y [enlace](https://evil.example) <img src=x onerror=alert(1)>'],
      evidence: [
        { id: 'EV-1', label: 'Externo', target: { kind: 'URL', ref: 'https://evil.example' } as never },
        { id: 'MAT-021', label: 'Material', target: { kind: 'MATERIAL', ref: 'MAT-021' } },
      ],
      actions: [{ kind: 'OPEN', label: 'Abrir fuera', target: { kind: 'URL', ref: 'https://evil.example' } as never }],
      asOf: '2026-12-11T06:00:00-05:00',
    })
    const user = userEvent.setup()
    renderAs('ADIN', '/assistant')
    const dialog = await screen.findByRole('dialog')
    await user.type(within(dialog).getByRole('textbox', { name: 'Tu pregunta' }), 'prueba{Enter}')
    expect(await within(dialog).findByText(/<b>negrita<\/b> y \[enlace\]\(https:\/\/evil\.example\)/)).toBeInTheDocument()
    expect(dialog.querySelector('b')).toBeNull()
    expect(dialog.querySelector('img[src="x"]')).toBeNull()
    const hrefs = within(dialog).getAllByRole('link').map((l) => l.getAttribute('href'))
    expect(hrefs).toEqual(['/materials/MAT-021'])
    expect(within(dialog).queryByRole('link', { name: 'Abrir fuera' })).not.toBeInTheDocument()
  })

  it('Enter envía, Mayús+Enter salta de línea y muestra el contador desde 400 caracteres', async () => {
    const user = userEvent.setup()
    renderAs('ADIN', '/assistant')
    const dialog = await screen.findByRole('dialog')
    const field = within(dialog).getByRole('textbox', { name: 'Tu pregunta' })
    expect(field).toHaveAttribute('maxlength', '500')
    expect(field).toHaveAttribute('name', 'question')

    await user.type(field, 'uno{Shift>}{Enter}{/Shift}dos')
    expect(field).toHaveValue('uno\ndos')

    await user.clear(field)
    fireEvent.change(field, { target: { value: 'a'.repeat(420) } })
    expect(within(dialog).getByText('420/500')).toBeInTheDocument()
  })

  it('una pregunta de 500 caracteres sin espacios se acepta y no rompe el turno', async () => {
    const long = `MAT-021${'x'.repeat(493)}`
    const user = userEvent.setup()
    renderAs('ADIN', '/assistant')
    const dialog = await screen.findByRole('dialog')
    fireEvent.change(within(dialog).getByRole('textbox', { name: 'Tu pregunta' }), { target: { value: long } })
    await user.click(within(dialog).getByRole('button', { name: 'Enviar pregunta' }))
    expect(await within(dialog).findByText(long)).toBeInTheDocument()
    await within(dialog).findByText('Resumen')
  })

  it('«Nueva conversación» borra el hilo y vuelve al saludo', async () => {
    const user = userEvent.setup()
    renderAs('ADIN', '/assistant')
    const dialog = await screen.findByRole('dialog')
    await user.type(within(dialog).getByRole('textbox', { name: 'Tu pregunta' }), 'MAT-021{Enter}')
    await within(dialog).findByText('Resumen')
    await user.click(within(dialog).getByRole('button', { name: 'Nueva conversación' }))
    expect(within(dialog).getByText('Hola, ¿qué quieres revisar?')).toBeInTheDocument()
  })

  it('el hilo guarda como máximo 20 turnos', async () => {
    const user = userEvent.setup()
    renderAs('ADIN', '/assistant')
    const dialog = await screen.findByRole('dialog')
    const field = within(dialog).getByRole('textbox', { name: 'Tu pregunta' })
    for (let i = 1; i <= 21; i++) {
      await user.type(field, `OC-${4000 + i}{Enter}`)
      await waitFor(() => expect(within(dialog).queryByText('Buscando evidencia…')).not.toBeInTheDocument())
    }
    expect(dialog.querySelectorAll('article.turn')).toHaveLength(20)
    expect(within(dialog).queryByText('OC-4001')).not.toBeInTheDocument()
    expect(within(dialog).getByText('OC-4021')).toBeInTheDocument()
  }, 30000)

  it('el rol AUDITOR también puede preguntar', async () => {
    const user = userEvent.setup()
    renderAs('AUDITOR', '/assistant')
    const dialog = await screen.findByRole('dialog')
    await user.type(within(dialog).getByRole('textbox', { name: 'Tu pregunta' }), 'MAT-021{Enter}')
    expect(await within(dialog).findByText(/stock físico 0/)).toBeInTheDocument()
  })
})
