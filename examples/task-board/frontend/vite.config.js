import { defineConfig } from 'vite'
import vue from '@vitejs/plugin-vue'

// 开发期：端口固定 5175，/api 代理到本机后端 18080
// 生产期：由 nginx.conf 负责 SPA fallback 与 /api 反代到 backend:8080
export default defineConfig({
  plugins: [vue()],
  server: {
    port: 5175,
    strictPort: true,
    proxy: {
      '/api': {
        target: 'http://127.0.0.1:18080',
        changeOrigin: true,
      },
    },
  },
  preview: {
    port: 5176,
    strictPort: false,
    // 预览模式同样把 /api 代理到后端，便于本地联调
    proxy: {
      '/api': {
        target: 'http://127.0.0.1:18080',
        changeOrigin: true,
      },
    },
  },
  build: {
    outDir: 'dist',
    sourcemap: false,
  },
})