import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import { defineConfig } from 'vite'

export default defineConfig({
  plugins: [react(), tailwindcss()],
  server: {
    // Keep the documented development URL stable when another process uses this port.
    port: 5174,
    strictPort: true,
    proxy: {
      // The backend routes already include /api, so preserve the request path.
      '/api': {
        target: 'http://localhost:5000',
        changeOrigin: true,
      },
    },
  },
})
