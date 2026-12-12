// Smoke sin credenciales. El único POST contiene un objeto vacío y debe fallar antes de autenticar.
import assert from 'node:assert/strict'
import { createServer as createHttpServer } from 'node:http'
import { createServer } from 'vite'

async function throughVite(check) {
  const server = await createServer({
    mode: 'aws',
    server: { host: '127.0.0.1', port: 0, hmr: false, open: false },
    optimizeDeps: { noDiscovery: true },
    logLevel: 'error',
  })
  try {
    await server.listen()
    const origin = 'http://127.0.0.1:' + server.httpServer.address().port
    await check(origin)
  } finally {
    await server.close()
  }
}

async function verifyIsolation() {
  const mock = createHttpServer((req, res) => {
    res.setHeader('Set-Cookie', 'rg_session=test; HttpOnly; SameSite=Lax; Path=/api/v1')
    res.setHeader('X-Observed-Origin', req.headers.origin || '')
    res.end(req.headers.cookie || '')
  })
  const previous = process.env.CORE_AWS_ORIGIN
  try {
    await new Promise((resolve) => mock.listen(0, '127.0.0.1', resolve))
    process.env.CORE_AWS_ORIGIN = 'http://127.0.0.1:' + mock.address().port
    await throughVite(async (origin) => {
      for (const [cookie, expected] of [
        ['rg_session=local; unrelated=value', ''],
        ['rg_session=local; rg_aws_session=test', 'rg_session=test'],
      ]) {
        const response = await fetch(origin + '/api/v1/me', { headers: { cookie, Origin: origin } })
        assert.equal(response.headers.get('x-observed-origin'), process.env.CORE_AWS_ORIGIN)
        assert.equal(await response.text(), expected)
        assert.equal(response.headers.get('set-cookie'), 'rg_aws_session=test; HttpOnly; SameSite=Lax; Path=/api/v1')
      }
      const foreign = await fetch(origin + '/api/v1/me', { headers: { Origin: 'https://other.example' } })
      assert.equal(foreign.headers.get('x-observed-origin'), 'https://other.example')
    })
  } finally {
    mock.close()
    if (previous === undefined) delete process.env.CORE_AWS_ORIGIN
    else process.env.CORE_AWS_ORIGIN = previous
  }
}

await verifyIsolation()
console.log('Sesiones AWS y local separadas')
await throughVite(async (origin) => {
  for (const path of ['me', 'materials', 'dashboard', 'jobs/latest', 'purchase-orders', 'inventory/movements']) {
    const res = await fetch(origin + '/api/v1/' + path, { signal: AbortSignal.timeout(12000) })
    console.log(path, res.status)
    assert.equal(res.status, 401, path)
    assert.equal((await res.json()).code, 'SESSION_REQUIRED')
  }
  const login = await fetch(origin + '/api/v1/login', {
    method: 'POST', headers: { Origin: origin, 'Content-Type': 'application/json' },
    body: '{}', signal: AbortSignal.timeout(12000),
  })
  assert.equal(login.status, 422)
  assert.equal((await login.json()).code, 'INVALID_LOGIN')
  console.log('Origen aceptado por Core y JSON vacío rechazado')
})
