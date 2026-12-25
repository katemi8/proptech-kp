import { defineConfig, loadEnv } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'

function normalizeSupabaseUrl(value: string): string {
  return value.trim().replace(/\/rest\/v1\/?$/i, '').replace(/\/+$/, '')
}

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), '')
  const supabaseOrigin = normalizeSupabaseUrl(env.VITE_SUPABASE_URL ?? '')

  return {
    base: './',
    plugins: [
      react(),
      tailwindcss(),
      {
        name: 'supabase-preconnect',
        transformIndexHtml(html) {
          if (!supabaseOrigin.startsWith('https://')) return html
          return html.replace(
            '<head>',
            `<head>\n    <link rel="preconnect" href="${supabaseOrigin}" crossorigin />\n    <link rel="dns-prefetch" href="${supabaseOrigin}" />`,
          )
        },
      },
    ],
    build: {
      rollupOptions: {
        output: {
          manualChunks(id) {
            if (id.includes('@supabase')) return 'supabase'
            if (id.includes('node_modules/lucide-react')) return 'icons'
          },
        },
      },
    },
  }
})