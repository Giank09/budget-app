// Vite is the tool that runs the app while we develop and builds the final files.
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import { defineConfig } from 'vite'

export default defineConfig({
  // './' makes the built app work from any web address (needed for GitHub Pages).
  base: './',
  plugins: [react(), tailwindcss()],
  // Lets you open the dev server from a phone on the same Wi-Fi.
  server: { host: true },
})
