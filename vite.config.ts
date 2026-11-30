import { defineConfig } from 'vite'
import tailwind from '@tailwindcss/vite'
import { VitePWA } from 'vite-plugin-pwa'

const env = (globalThis as { process?: { env?: Record<string, string | undefined> } }).process?.env ?? {}
const paginas = env.GITHUB_PAGES === 'true'
const repo = env.GITHUB_REPOSITORY || ''
const defaultPagesBase = repo.endsWith('/Harmonize-003') ? '/Harmonize-003/' : '/Harmonize-Teste/'
const base = paginas ? (env.PAGES_BASE || defaultPagesBase) : './'

export default defineConfig({
  base,
  build: {
    rollupOptions: {
      output: { manualChunks: id => id.includes('/node_modules/@supabase/') ? 'supabase' : undefined }
    }
  },
  plugins: [tailwind(), VitePWA({
    registerType: 'autoUpdate',
    workbox: {
      navigateFallback: 'index.html',
      globPatterns: ['**/*.{html,js,css,png,jpg,jpeg}']
    },
    manifest: {
      name: 'Jimena Andrade — Harmonize', short_name: 'Harmonize', lang: 'pt-BR',
      start_url: base, scope: base, display: 'standalone',
      theme_color: '#4A5D3A', background_color: '#F5EFE6',
      icons: [192, 512].map(size => ({src: `icone-${size}.png`, sizes: `${size}x${size}`, type: 'image/png'}))
    }
  })]
})
