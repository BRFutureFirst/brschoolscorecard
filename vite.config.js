import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import agents from './vite.agents.js'
import seo from './vite.seo.js'

export default defineConfig({
  plugins: [react(), tailwindcss(), seo(), agents()],
  build: { chunkSizeWarningLimit: 800 }, // recharts is the bulk; one chunk is fine for a static civic site
})
