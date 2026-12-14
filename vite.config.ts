import { createRequire } from 'node:module'
import { defineConfig } from 'vitest/config'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import { VitePWA } from 'vite-plugin-pwa'
import pkg from './package.json' with { type: 'json' }

const require = createRequire(import.meta.url)
const pwaRequire = createRequire(require.resolve('vite-plugin-pwa'))
const workboxWindowPath = pwaRequire.resolve('workbox-window')

export default defineConfig({
  resolve: {
    alias: {
      'workbox-window': workboxWindowPath,
    },
  },
  test: {
    exclude: ['obsidian-web/**', '**/node_modules/**', '**/dist/**', '**/ios/**', '**/.claude/**', '**/.cache/**'],
    // Тест палитры читает токены как текст (?raw); без этого Vitest отдаёт CSS пустым.
    css: { include: [/src\/design\/tokens\.css/, /src\/index\.css/] },
  },
  define: {
    __APP_VERSION__: JSON.stringify(pkg.version),
  },
  plugins: [
    react(),
    tailwindcss(),
    VitePWA({
      registerType: 'prompt',
      includeAssets: ['icons/icon.svg'],
      manifest: {
        name: 'OpenEyes — тренер привычек',
        short_name: 'OpenEyes',
        description: 'Маленькие шаги — большие перемены: привычки, навыки и хобби.',
        lang: 'ru',
        start_url: '/',
        scope: '/',
        display: 'standalone',
        orientation: 'portrait',
        theme_color: '#F3F1FA',
        background_color: '#F3F1FA',
        categories: ['health', 'lifestyle', 'productivity'],
        icons: [
          { src: 'icons/icon-192.png', sizes: '192x192', type: 'image/png' },
          { src: 'icons/icon-512.png', sizes: '512x512', type: 'image/png' },
          { src: 'icons/icon-maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
      },
      workbox: {
        globPatterns: ['**/*.{js,css,html,svg,png,woff2}'],
        // Старые кэши удаляются, как только новая версия взяла управление.
        cleanupOutdatedCaches: true,
        // API синхронизации — всегда в сеть, не в SPA-фоллбэк и не в кэш.
        navigateFallbackDenylist: [/^\/api\//],
        // Клик по уведомлению и будущие push от сервера напоминаний.
        importScripts: ['sw-notify.js'],
      },
    }),
  ],
  // Локально /api ведёт на PocketBase (как nginx на сервере): bun run dev + pocketbase serve --http=127.0.0.1:8090
  server: {
    host: '0.0.0.0',
    port: 5000,
    strictPort: true,
    allowedHosts: ['.replit.dev', '.replit.app'],
    proxy: { '/api/telegram': 'http://127.0.0.1:8099', '/api': 'http://127.0.0.1:8090' },
  },
  preview: { proxy: { '/api/telegram': 'http://127.0.0.1:8099', '/api': 'http://127.0.0.1:8090' } },
  build: {
    chunkSizeWarningLimit: 600,
    rollupOptions: {
      output: {
        manualChunks(id: string) {
          if (
            id.includes('node_modules/@capacitor/') ||
            id.includes('node_modules/@capacitor-community/') ||
            id.includes('node_modules/@capawesome/') ||
            id.includes('node_modules/@aparajita/')
          ) {
            return 'vendor-capacitor'
          }
          if (id.includes('node_modules/framer-motion')) return 'vendor-framer'
          if (id.includes('node_modules/lucide-react')) return 'vendor-icons'
          if (id.includes('node_modules/react') || id.includes('node_modules/react-dom') || id.includes('node_modules/react-router')) return 'vendor-react'
          if (id.includes('node_modules/dexie')) return 'vendor-db'
        },
      },
    },
  },
})
