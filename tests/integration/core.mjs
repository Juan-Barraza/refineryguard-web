// Solo contra un entorno desechable, con usuarios de prueba por rol y el libro del reto.
import { chromium } from 'playwright'
import { preview } from 'vite'
import assert from 'node:assert/strict'

const password = process.env.CORE_TEST_PASSWORD
const target = process.env.CORE_PROXY_TARGET
if (!password || !/^http:\/\/127\.0\.0\.1:\d+$/.test(target) || process.env.CORE_TEST_DISPOSABLE !== 'yes')
  throw new Error('Falta entorno aislado')
const server = await preview({ preview: { host: '127.0.0.1', port: 14173, strictPort: true } })
const origin = 'http://127.0.0.1:14173'
let browser
try {
  browser = await chromium.launch({ channel: process.env.CORE_BROWSER || undefined, headless: true })
  const page = await browser.newPage({ viewport: { width: 1440, height: 940 } })
  page.setDefaultTimeout(20000)
  const issues = []
  page.on('pageerror', (err) => {
    console.error(err.message)
    issues.push(err.message)
  })
  page.on('response', (r) => {
    if (r.status() >= 400 && !r.url().endsWith('/me')) {
      console.error(r.status(), r.url())
      issues.push(r.url())
    }
  })
  async function visit(path) {
    await page.goto(origin + path, { waitUntil: 'networkidle' })
    const body = await page.locator('body').innerText()
    console.log('Visit', path)
    assert.ok(body.length > 60 && !/No pudimos cargar|Error al cargar|Iniciar sesión/i.test(body), path)
  }
  async function login(role) {
    await page.goto(origin + '/login')
    await page.getByLabel('Usuario o correo').fill(role.toLowerCase())
    await page.getByLabel('Contraseña').fill(password)
    await page.getByRole('button', { name: 'Iniciar sesión' }).click()
    await page.waitForURL((url) => url.pathname !== '/login')
    await page.locator('.topbar__user .role-badge').waitFor()
    assert.equal(await page.locator('.topbar__user .role-badge').innerText(), role)
  }
  async function logout() {
    await page.getByRole('button', { name: 'Salir', exact: true }).first().click()
    await page.waitForURL('**/login')
  }
  async function get(path) {
    const res = await page.request.get(origin + '/api/v1' + path)
    assert.equal(res.status(), 200, path)
    return res.json()
  }
  async function submit(label, fields, path) {
    await page.getByRole('button', { name: label, exact: true }).first().click()
    const modal = page.locator('dialog[open]')
    for (const [name, value] of Object.entries(fields)) await modal.locator('[name="' + name + '"]').fill(value)
    const sent = page.waitForResponse((r) => r.url().endsWith(path) && r.request().method() === 'POST')
    await modal.getByRole('button', { name: 'Confirmar' }).click()
    const res = await sent
    assert.ok(res.ok(), path + ' ' + res.status())
    await modal.waitFor({ state: 'hidden' })
    return res.json()
  }
  async function purchase() {
    await login('ADIN')
    await visit('/dashboard')
    let result
    if (process.env.CORE_REUSE_JOB === 'yes') result = await get('/jobs/latest')
    else {
      await visit('/recommendations')
      const started = page.waitForResponse((r) => r.url().endsWith('/analyses'))
      await page.getByRole('button', { name: 'Ejecutar análisis' }).first().click()
      const accepted = await started
      assert.equal(accepted.status(), 202)
      const { job_id } = await accepted.json()
      const job = await page.waitForResponse(
        async (r) => r.url().endsWith(job_id) && ['SUCCEEDED', 'FAILED'].includes((await r.json()).status),
        { timeout: 150000 },
      )
      result = await job.json()
    }
    console.log('job', result.status, result.indicators?.length, result.error?.code)
    assert.equal(result.status, 'SUCCEEDED')
    assert.equal(result.indicators.length, 100)
    const buy = result.result.find((r) => r.material_code === 'MAT-018')
    assert.equal(buy.quantity, 5)
    const recPath = '/recommendations/' + buy.id
    if (process.env.CORE_REUSE_JOB !== 'yes') {
      await visit(recPath)
      await visit('/simulations')
      for (const path of [
        '/materials',
        '/materials/MAT-018',
        '/materials/MAT-021',
        '/maintenance',
        '/suppliers',
        '/purchase-orders',
        '/procurement',
      ])
        await visit(path)
    }
    const oc = (await get('/purchase-orders?status=OPEN')).items[0]
    await visit('/purchase-orders/' + oc.id)
    async function decide(label, action) {
      await page.getByRole('button', { name: label, exact: true }).first().click()
      const modal = page.locator('dialog[open]')
      await modal.locator('textarea').fill('Verificación de integración para el material del reto.')
      await modal.getByRole('checkbox').check()
      const sent = page.waitForResponse((r) => r.url().endsWith('/' + action) && r.request().method() === 'POST')
      await modal.locator('[type=submit]').click()
      const res = await sent
      assert.ok(res.ok(), action + ' ' + res.status())
      await modal.waitFor({ state: 'hidden' })
    }
    if (process.env.CORE_TEST_CHAT === 'yes') {
      await visit('/materials/MAT-018?asistente=1')
      await page.getByLabel('Tu pregunta').fill('¿Cuál es el stock de MAT-018?')
      const chat = page.waitForResponse((r) => r.url().endsWith('/assistant/chat'))
      await page.getByRole('button', { name: 'Enviar pregunta' }).click()
      const answer = await (await chat).json()
      assert.ok(['gemini', 'local'].includes(answer.provider))
      assert.ok(answer.evidence_ids.includes('material:MAT-018'))
      console.log('chat', answer.provider)
      await page.keyboard.press('Escape')
    }
    if (buy.status === 'PROPOSED' && buy.requires_technical) {
      await logout()
      await login('ENGINEERING')
      await visit(recPath)
      await decide('Validar', 'validate')
      await logout()
      await login('ADIN')
    }
    await visit(recPath)
    if (['PROPOSED', 'TECH_VALIDATED'].includes(buy.status)) await decide('Aprobar', 'approve')
    await logout()
    await login('MANAGER')
    await visit(recPath)
    if (buy.status !== 'BUDGET_APPROVED')
      await submit(
        'Aprobar presupuesto',
        { reason: 'Prueba de presupuesto del reto', cost: '40000' },
        recPath + '/approve',
      )
    await logout()
    await login('PROCUREMENT')
    await visit(recPath)
    const number = 'TEST-' + Date.now()
    const future = new Date(Date.now() + 30 * 86400000).toISOString().slice(0, 10)
    await submit(
      'Emitir orden de compra',
      { order: number, date: future, supplier: 'PV-10', price: '40000' },
      '/purchase-orders',
    )
    const po = '/purchase-orders/' + number
    await visit(po)
    await submit('Reportar retraso', { reason: 'Prueba logística' }, po + '/events')
    await visit('/dashboard')
    assert.ok((await get('/alerts')).items.find((a) => a.purchase_order_id === number))
    assert.ok((await get('/tasks')).items.find((t) => t.purchase_order_id === number))
    await logout()
    await login('WAREHOUSE')
    await visit('/procurement')
    await page.getByPlaceholder('Código o descripción').fill('MAT-018')
    await page
      .getByRole('option', { name: /MAT-018/ })
      .first()
      .click()
    await page.locator('input[id$="-qty"]').fill('5')
    await page.locator('input[name=note]').fill('Recepción de integración')
    const receipt = page.waitForResponse((r) => r.url().endsWith(po + '/events'))
    await page.locator('.pc-form button[type=submit]').click()
    assert.equal((await receipt).status(), 201)
    const material = await get('/materials/MAT-018')
    assert.equal(material.stock_on_hand, 5)
    assert.equal(material.in_transit, 0)
    console.log('OK · aprobación, presupuesto, orden, retraso, alerta, tarea y recepción')
    await logout()
    for (const role of ['ENGINEERING', 'MAINTENANCE', 'AUDITOR', 'ADMIN']) {
      await login(role)
      await visit(
        {
          WAREHOUSE: '/procurement',
          MAINTENANCE: '/maintenance',
          PROCUREMENT: '/purchase-orders/' + oc.id,
          ADMIN: '/materials',
        }[role] ?? recPath,
      )
      await logout()
    }
  }
  if (process.env.CORE_TEST_PLANS_ONLY !== 'yes') await purchase()
  await login('MAINTENANCE')
  await visit('/maintenance')
  const date = new Date(Date.now() + 20 * 86400000).toISOString().slice(0, 10)
  const created = await submit('Crear plan', { date, code: 'MAT-018', qty: '2' }, '/plans')
  const path = '/plans/' + created.id + '/reservations'
  const pagePath = '/maintenance?date=' + date + '&plan=' + created.id
  await visit(pagePath)
  await submit('Reservar', { qty: '1', reason: 'Prueba reserva' }, path)
  assert.equal((await get('/materials/MAT-018')).available_qty, 4)
  const reservation = (await get(path)).items[0]
  await submit('Liberar', { reason: 'Prueba de liberación' }, path + '/' + reservation.id + '/release')
  assert.equal((await get('/materials/MAT-018')).available_qty, 5)
  await visit(pagePath)
  const allocated = await submit('Reservar', { qty: '1', reason: 'Prueba de consumo' }, path)
  await logout()
  await login('WAREHOUSE')
  await visit(pagePath)
  await submit('Consumir', { reason: 'Consumo de prueba' }, path + '/' + allocated.id + '/consume')
  assert.equal((await get('/materials/MAT-018')).stock_on_hand, 4)
  await logout()
  console.log('OK · crear plan, reservar, liberar y consumir')
  assert.deepEqual(issues, [])
  console.log('OK · integración sin errores de navegador')
} finally {
  await browser?.close()
  server.httpServer.close()
}
