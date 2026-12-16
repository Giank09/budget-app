// Vite is the tool that runs the app while we develop and builds the final files.
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import { defineConfig } from 'vite'
import { VitePWA } from 'vite-plugin-pwa'

export default defineConfig({
  // './' makes the built app work from any web address (needed for GitHub Pages).
  base: './',
  plugins: [
    react(),
    tailwindcss(),
    // Makes the app installable and lets it work with no internet.
    // A "service worker" saves a copy of the app's files on the device.
    VitePWA({
      registerType: 'autoUpdate', // quietly switch to a new version when one is published
      includeAssets: ['favicon.svg', 'apple-touch-icon.png'],
      manifest: {
        name: 'Our Budget',
        short_name: 'Budget',
        description: 'A private budget for two. All data stays on this device.',
        theme_color: '#7a2b5c',
        background_color: '#eeefe8',
        display: 'standalone', // opens like a normal app, without the browser bar
        orientation: 'any',
        start_url: './',
        scope: './',
        icons: [
          { src: 'pwa-192.png', sizes: '192x192', type: 'image/png' },
          { src: 'pwa-512.png', sizes: '512x512', type: 'image/png' },
          { src: 'maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
      },
      workbox: {
        globPatterns: ['**/*.{js,css,html,svg,png,woff2}'],
      },
    }),
  ],
  // Lets you open the dev server from a phone on the same Wi-Fi.
  server: { host: true },
})
