import fs from 'node:fs'
import react from '@vitejs/plugin-react'
import { defineConfig, type Plugin } from 'vite'
import { VitePWA } from 'vite-plugin-pwa'

/**
 * Sólo en desarrollo: sirve un export de prueba en /__dev/export.zip si se
 * arranca con DEV_EXPORT=/ruta/al/export.zip (nunca entra en el build).
 */
function devExport(): Plugin {
  return {
    name: 'dev-export',
    apply: 'serve',
    configureServer(server) {
      server.middlewares.use('/__dev/export.zip', (_req, res) => {
        const path = process.env.DEV_EXPORT
        if (!path || !fs.existsSync(path)) {
          res.statusCode = 404
          res.end()
          return
        }
        res.setHeader('Content-Type', 'application/zip')
        fs.createReadStream(path).pipe(res)
      })
    },
  }
}

export default defineConfig({
  build: { chunkSizeWarningLimit: 700 },
  plugins: [
    react(),
    devExport(),
    VitePWA({
      registerType: 'autoUpdate',
      includeAssets: ['favicon.svg', 'apple-touch-icon.png'],
      manifest: {
        name: 'Chats',
        short_name: 'Chats',
        lang: 'es',
        description: 'Recreación de conversaciones exportadas de WhatsApp',
        display: 'standalone',
        start_url: '/',
        background_color: '#161717',
        theme_color: '#161717',
        icons: [
          { src: 'icon-192.png', sizes: '192x192', type: 'image/png' },
          { src: 'icon-512.png', sizes: '512x512', type: 'image/png' },
          { src: 'icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
      },
      workbox: {
        globPatterns: ['**/*.{js,css,html,svg,png,woff2,wasm}'],
        // Modelo de mejora de voz del decodificador: no lo usamos (4 MB).
        globIgnores: ['**/opus-ml-*.js'],
        maximumFileSizeToCacheInBytes: 8 * 1024 * 1024,
        navigateFallbackDenylist: [/^\/__dev\//],
      },
    }),
  ],
})
