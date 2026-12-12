import { afterEach, describe, expect, it, vi } from 'vitest'
import { apiPost, setCsrf } from '../../src/shared/api/client'
import { materials } from '../../src/shared/api/catalog'
import { movements, suppliers } from '../../src/shared/api/operations'
import { askCore } from '../../src/shared/api/insights'

afterEach(() => {
  vi.unstubAllGlobals()
  setCsrf(null)
})

function mockCore(data: Record<string, unknown>) {
  const request = vi.fn(async (path: string, _opts: RequestInit) => {
    const key = path.split('?')[0].slice('/api/v1'.length)
    if (!(key in data)) throw new Error('Unexpected ' + path)
    const body = data[key]
    return body === undefined
      ? new Response(null, { status: 204 })
      : Response.json(Array.isArray(body) ? { items: body, total: body.length, page: 1 } : body)
  })
  vi.stubGlobal('fetch', request)
  return request
}

describe('Contrato público de Core', () => {
  it('cierra la sesión con CSRF y acepta 204', async () => {
    const request = mockCore({ '/logout': undefined })
    setCsrf('prueba')
    await apiPost('/logout', undefined)
    expect(request.mock.calls[0][1].headers).toMatchObject({ 'X-CSRF-Token': 'prueba' })
  })
  it('respeta el permiso de lectura y separa físico de tránsito', async () => {
    const request = mockCore({
      '/materials': [{ code: 'MAT-021', class: 'B', stock_on_hand: 0, in_transit: 3, inventory_position: 3 }],
    })
    const result = await materials({ sort: 'code', page: 1, pageSize: 10 }, false)
    expect(result.items[0]).toMatchObject({ stockOnHand: 0, inTransit: 3, position: 3 })
    expect(request).toHaveBeenCalledTimes(1)
  })
  it('presenta el consumo como salida sin restarlo otra vez del saldo', async () => {
    mockCore({ '/inventory/movements': [{ movement_type: 'CONSUMPTION', quantity: 2, balance_after: 3 }] })
    expect((await movements(1, 10)).items[0]).toMatchObject({ quantity: -2, balanceAfter: 3 })
  })
  it('muestra solo las seis ventanas de OTIF, sin inventar entregas', async () => {
    mockCore({
      '/dashboard': { as_of: '2026-11-30' },
      '/suppliers': [{ id: 'PV-10' }],
      '/materials': [],
      '/purchase-orders': [],
    })
    const card = (await suppliers(1, 6)).items[0]
    expect(card.otifTrend).toHaveLength(6)
    expect(card.otif).toBeNull()
  })
  it('envía referencias y distingue una respuesta local de Gemini', async () => {
    const request = mockCore({
      '/materials': [{ code: 'MAT-018' }],
      '/assistant/chat': { answer: 'Prueba', provider: 'local', warnings: [], evidence_ids: ['material:MAT-018'] },
    })
    const answer = await askCore({ question: '¿Stock de MAT-018?' }, new AbortController().signal)
    expect(answer.engine).toBe('RULES')
    expect(JSON.parse(String(request.mock.calls[1][1].body)).context).toEqual([
      { code: 'MAT-018', evidence_id: 'material:MAT-018' },
    ])
  })
})
