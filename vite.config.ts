import { loadEnv } from 'vite'
import { defineConfig } from 'vitest/config'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'

export default defineConfig(({ mode }) => {
  const target = loadEnv(mode, '.', 'CORE_').CORE_PROXY_TARGET || 'http://127.0.0.1:8088'
  const proxy = { '/api/v1': { target, changeOrigin: false } }
  return {
    plugins: [react(), tailwindcss()],
    server: { proxy },
    preview: { proxy },
    test: { environment: 'jsdom', setupFiles: './tests/setup.ts' },
  }
})
