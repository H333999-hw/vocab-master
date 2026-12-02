import tailwindcss from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'
import path from 'node:path'
import { defineConfig } from 'vite'

// https://vite.dev/config/
export default defineConfig({
  // GitHub Pages 部署在子路径 /vocab-master/，本地开发不影响
  base: '/vocab-master/',
  plugins: [react(), tailwindcss()],
  resolve: {
    alias: {
      '@': path.resolve(import.meta.dirname, './src'),
    },
  },
  server: {
    // 绑定所有 IPv4 接口，避免默认仅监听 IPv6 [::1] 导致 localhost(127.0.0.1) 拒绝连接
    host: '0.0.0.0',
    proxy: {
      '/api/dict-net': {
        target: 'https://www.dictionary.net',
        changeOrigin: true,
        rewrite: (p) => p.replace(/^\/api\/dict-net/, '/zh/dictionary'),
      },
    },
  },
})
