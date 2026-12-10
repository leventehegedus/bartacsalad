import tailwindcss from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'
import path from 'node:path'
import { defineConfig } from 'vite'

export default defineConfig({
  plugins: [react(), tailwindcss()],
  resolve: {
    alias: {
      '@': path.resolve(import.meta.dirname, 'src'),
      '@shared': path.resolve(import.meta.dirname, 'shared'),
    },
  },
  server: {
    proxy: {
      '/api': {
        target: `http://localhost:${process.env.API_PORT ?? 3000}`,
        // The API compares Origin with the public host; the proxy would otherwise present :3000.
        configure: (proxy) =>
          proxy.on('proxyReq', (req, incoming) =>
            req.setHeader('x-forwarded-host', incoming.headers.host ?? ''),
          ),
      },
    },
  },
})
