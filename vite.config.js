import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import { VitePWA } from 'vite-plugin-pwa'

export default defineConfig({
  plugins: [
    react(),
    VitePWA({
      registerType: 'autoUpdate',
      includeAssets: ['icon-192.png', 'icon-512.png'],
      manifest: {
        name: 'OH FLEET',
        short_name: 'OH FLEET',
        description: 'Gestión y trazabilidad de vehículos de OH Casas Modulares',
        lang: 'es',
        start_url: '/',
        display: 'standalone',
        background_color: '#F2F5F9',
        theme_color: '#2E5E8C',
        icons: [
          { src: '/icon-192.png', sizes: '192x192', type: 'image/png' },
          { src: '/icon-512.png', sizes: '512x512', type: 'image/png' },
          { src: '/icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
      },
      workbox: {
        // Nunca guardar en caché las llamadas a Supabase
        navigateFallbackDenylist: [/^\/functions/, /^\/rest/, /^\/auth/],
      },
    }),
  ],
})
