import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

// The Vite dev server proxies the bridge API so the page and the agent share
// one origin (no CORS headaches). `dsh` owns :3080; the bridge owns :8899.
export default defineConfig({
  plugins: [react()],
  server: {
    port: 5173,
    proxy: {
      '/api': {
        target: 'http://127.0.0.1:8899',
        changeOrigin: true,
      },
    },
  },
})
