import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

// Relative paths, so the built site works at any address. GitHub Pages serves it from docs/.
export default defineConfig({
  base: './',
  build: { outDir: 'docs' },
  plugins: [react()],
})
