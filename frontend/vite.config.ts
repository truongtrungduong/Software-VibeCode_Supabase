import react from '@vitejs/plugin-react'
import { defineConfig, loadEnv } from 'vite'

// Front-end chạy ở port 6201. Khi chạy local, mọi request /api được chuyển tiếp tới Edge Function "api".
// API_PROXY_TARGET mặc định là Supabase local (`npx supabase start` + `npx supabase functions serve api`);
// chạy function trực tiếp bằng Deno thì đặt API_PROXY_TARGET=http://localhost:8000/api trong frontend/.env.local.
export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), '')
  const target = new URL(env.API_PROXY_TARGET || 'http://127.0.0.1:54321/functions/v1/api')
  const basePath = target.pathname.replace(/\/+$/, '')

  return {
    plugins: [react()],
    server: {
      port: 6201,
      strictPort: true,
      proxy: {
        '/api': {
          target: target.origin,
          changeOrigin: true,
          rewrite: (path) => basePath + path.replace(/^\/api/, ''),
        },
      },
    },
    preview: { port: 6201, strictPort: true },
    build: { chunkSizeWarningLimit: 1600 },
  }
})
