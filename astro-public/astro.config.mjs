import sitemap from '@astrojs/sitemap'
import tailwindcss from '@tailwindcss/vite'
import { defineConfig } from 'astro/config'

import { cloudflareFiles } from './build/cloudflare-files.mjs'

export default defineConfig({
  output: 'static',
  site: 'https://wasd09090030.top',
  trailingSlash: 'never',
  build: {
    format: 'file'
  },
  integrations: [sitemap(), cloudflareFiles()],
  vite: {
    plugins: [tailwindcss()]
  }
})
