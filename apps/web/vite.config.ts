/// <reference types="vitest/config" />
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { VitePWA } from 'vite-plugin-pwa';
import { fileURLToPath } from 'node:url';

export default defineConfig({
  plugins: [
    react(),
    VitePWA({
      registerType: 'autoUpdate',
      includeAssets: ['favicon.svg'],
      manifest: {
        name: 'Smart Assets',
        short_name: 'SmartAssets',
        description: 'Fixed asset management & tracking',
        theme_color: '#0f766e',
        background_color: '#ffffff',
        display: 'standalone',
        start_url: '/',
        icons: [
          { src: '/favicon.svg', sizes: '192x192 512x512', type: 'image/svg+xml', purpose: 'any' },
          { src: '/favicon.svg', sizes: '192x192 512x512', type: 'image/svg+xml', purpose: 'maskable' },
        ],
      },
      workbox: {
        maximumFileSizeToCacheInBytes: 6 * 1024 * 1024,
        navigateFallbackDenylist: [/^\/api/, /^\/graphql/, /^\/ws/],
        runtimeCaching: [
          {
            urlPattern: /^https?:\/\/[^/]+\/api\/(categories|locations)\/tree/,
            handler: 'StaleWhileRevalidate',
            options: { cacheName: 'hierarchy-cache' },
          },
        ],
      },
    }),
  ],
  resolve: {
    alias: {
      '@': fileURLToPath(new URL('./src', import.meta.url)),
      // consume the shared package as TS source: its CJS build (__exportStar)
      // defeats Rollup's named-export detection
      '@smart-assets/shared': fileURLToPath(
        new URL('../../packages/shared/src/index.ts', import.meta.url),
      ),
    },
  },
  build: {
    chunkSizeWarningLimit: 1500,
    rollupOptions: {
      output: {
        manualChunks: {
          excel: ['exceljs'],
          pdf: ['jspdf', 'jspdf-autotable'],
          charts: ['recharts'],
          map: ['leaflet', 'react-leaflet'],
          scan: ['@zxing/browser', '@zxing/library'],
          barcode: ['bwip-js'],
        },
      },
    },
  },
  server: {
    port: 5173,
    proxy: {
      '/api': 'http://localhost:3000',
      '/graphql': 'http://localhost:3000',
      '/ws': { target: 'http://localhost:3000', ws: true },
    },
  },
  test: {
    environment: 'jsdom',
    globals: true,
    setupFiles: ['./src/test/setup.ts'],
    css: false,
  },
});
