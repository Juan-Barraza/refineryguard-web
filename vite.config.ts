import { defineConfig } from 'vitest/config'
import react from '@vitejs/plugin-react'

export default defineConfig({
  plugins: [react()],
  server: { proxy: { '/api/v1': { target: 'http://localhost:8080', changeOrigin: true } } },
  test: { environment: 'jsdom', setupFiles: './tests/setup.ts' },
})
