import { loadEnv, type ProxyOptions } from 'vite'
import { defineConfig } from 'vitest/config'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import { coreOrigin } from './config/aws.json'

// Las cookies no distinguen puertos. Nunca reenviar la sesión local al balanceador.
function awsProxy(target: string): ProxyOptions {
  const upstream = new URL(target)
  if (!['http:', 'https:'].includes(upstream.protocol) || upstream.origin !== target) {
    throw new Error('CORE_AWS_ORIGIN debe ser un origen HTTP o HTTPS sin ruta ni barra final')
  }
  const configure: ProxyOptions['configure'] = (proxy) => {
    proxy.on('proxyReq', (outgoing, request) => {
      // El ALB normaliza Host. Solo se traduce el Origin exacto de este servidor local.
      const local = '127.0.0.1:' + request.socket.localPort
      if (request.headers.host === local && request.headers.origin === 'http://' + local) {
        outgoing.setHeader('origin', upstream.origin)
      }
      const session = request.headers.cookie?.split(/;\s*/).find((cookie) => cookie.startsWith('rg_aws_session='))
      outgoing.removeHeader('cookie')
      if (session) outgoing.setHeader('cookie', session.replace(/^rg_aws_session=/, 'rg_session='))
    })
    proxy.on('proxyRes', (response) => {
      const cookies = response.headers['set-cookie']
      if (cookies) {
        response.headers['set-cookie'] = cookies
          .filter((cookie) => cookie.startsWith('rg_session='))
          .map((cookie) => cookie.replace(/^rg_session=/, 'rg_aws_session='))
      }
    })
  }
  return { target, changeOrigin: true, configure }
}

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, '.', 'CORE_')
  const aws = mode === 'aws'
  const target = aws ? env.CORE_AWS_ORIGIN || coreOrigin : env.CORE_PROXY_TARGET || 'http://127.0.0.1:8088'
  const api: ProxyOptions = aws ? awsProxy(target) : { target, changeOrigin: false }
  const proxy = { '/api/v1/': api }
  const address = aws ? { host: '127.0.0.1', port: 5174, strictPort: true } : {}
  return {
    plugins: [react(), tailwindcss()],
    server: { ...address, proxy },
    preview: { ...address, proxy },
    test: { environment: 'jsdom', setupFiles: './tests/setup.ts' },
  }
})
