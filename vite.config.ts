import tailwindcss from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'
import path from 'node:path'
import { defineConfig } from 'vite'

// https://vite.dev/config/
export default defineConfig({
  plugins: [react(), tailwindcss()],
  resolve: {
    alias: {
      '@': path.resolve(import.meta.dirname, './src'),
    },
  },
  server: {
    proxy: {
      '/api/dict-net': {
        target: 'https://www.dictionary.net',
        changeOrigin: true,
        rewrite: (p) => p.replace(/^\/api\/dict-net/, '/zh/dictionary'),
      },
    },
  },
})
