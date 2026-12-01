import { fileURLToPath, URL } from 'node:url'

import { defineConfig } from 'vite'
import vue from '@vitejs/plugin-vue'
import vueDevTools from 'vite-plugin-vue-devtools'

const transcriptionApi = 'http://127.0.0.1:' + (process.env.TRANSCRIPTION_PORT ?? '3001')

// https://vite.dev/config/
export default defineConfig({
  plugins: [
    vue(),
    vueDevTools(),
  ],
  server: {
    proxy: {
      '/api/transcribe': {
        target: transcriptionApi,
        changeOrigin: true,
        configure(proxy) {
          proxy.on('proxyReq', (outgoing, request) => {
            const host = request.headers.host
            const localHost = /^(localhost|127\.0\.0\.1)(:\d+)?$/
            // Preserve the backend's origin check across the local dev proxy.
            if (host && localHost.test(host) && request.headers.origin === 'http://' + host) {
              outgoing.setHeader('Origin', transcriptionApi)
            }
          })
        },
      },
    },
  },
  resolve: {
    alias: {
      '@': fileURLToPath(new URL('./src', import.meta.url)),
    },
  },
})
