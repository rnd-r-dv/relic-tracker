/// <reference types="vitest/config" />
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { VitePWA } from 'vite-plugin-pwa';

// Inside Capacitor and Tauri the app is served from a custom protocol rather
// than https://. A service worker there caches assets that are already local
// and its fetch interception can break asset resolution, so `--mode native`
// drops it. Every other mode — including the default `production` used by
// `npm run build` — keeps the PWA exactly as it was.
export default defineConfig(({ mode }) => ({
  plugins: [
    react(),
    ...(mode === 'native'
      ? []
      : [
          VitePWA({
            registerType: 'autoUpdate',
            includeAssets: ['icon.svg'],
            manifest: {
              name: 'Relicfighter Card Tracker',
              short_name: 'Relicfighter',
              description: 'Battle tracker for the Relicfighter card game.',
              theme_color: '#14100c',
              background_color: '#0a0705',
              display: 'standalone',
              orientation: 'portrait',
              start_url: '/',
              icons: [
                { src: 'icon.svg', sizes: 'any', type: 'image/svg+xml', purpose: 'any maskable' },
              ],
            },
          }),
        ]),
  ],
  test: {
    environment: 'jsdom',
    setupFiles: ['./src/test-setup.ts'],
    globals: true,
  },
}));
