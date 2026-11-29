import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'

// The relative base supports hosting in a repository subdirectory. The plugins enable React and Tailwind processing.
export default defineConfig({
  base: './',
  plugins: [react(), tailwindcss()],
})
