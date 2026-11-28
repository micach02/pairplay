import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import path from 'node:path'

// Vendor chunks keep the first load small and cache well across deploys.
function manualChunks(id) {
  if (!id.includes('node_modules')) return undefined
  if (/node_modules[\\/](react|react-dom|react-router|react-router-dom|scheduler)[\\/]/.test(id)) return 'react'
  if (/node_modules[\\/](framer-motion|motion-dom|motion-utils)[\\/]/.test(id)) return 'motion'
  if (/node_modules[\\/]@supabase[\\/]/.test(id)) return 'supabase'
  return undefined
}

// VITE_BASE is '/pairplay/' for GitHub Pages project sites and '/' everywhere else (Vercel, Netlify, local).
export default defineConfig({
  base: process.env.VITE_BASE || '/',
  plugins: [react()],
  resolve: {
    alias: { '@': path.resolve(import.meta.dirname, 'src') },
  },
  build: {
    target: 'es2020',
    chunkSizeWarningLimit: 600,
    rollupOptions: { output: { manualChunks } },
  },
  test: {
    include: ['tests/**/*.test.js'],
    testTimeout: 60000,
    hookTimeout: 120000,
    pool: 'forks',
  },
})
