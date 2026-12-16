// Customer Management API trên Supabase Edge Functions (Deno + Hono).
// Endpoint: /api/auth, /api/users, /api/customers, /api/opportunities; lỗi dạng ProblemDetails; xác thực bằng JWT tự cấp.
// URL khi deploy:
//   https://<project-ref>.supabase.co/functions/v1/api/...
import { Hono } from 'hono'
import { problem, toProblem } from './lib/errors.ts'
import type { AppEnv } from './lib/security.ts'
import { auth } from './routes/auth.ts'
import { customers } from './routes/customers.ts'
import { opportunities } from './routes/opportunities.ts'
import { users } from './routes/users.ts'

const app = new Hono<AppEnv>().basePath('/api')
app.get('/health', (c) => c.json({ status: 'ok' }))
app.route('/auth', auth)
app.route('/users', users)
app.route('/customers', customers)
app.route('/opportunities', opportunities)
app.notFound(() => problem(404, 'Không tìm thấy tài nguyên.'))
app.onError((err) => toProblem(err))

// ---- CORS cho Front-end (Vercel) ----
// CORS_ORIGINS: danh sách origin, cách nhau bởi dấu phẩy; hỗ trợ ký tự đại diện,
// ví dụ "https://customer-mgmt.vercel.app,https://*.vercel.app,http://localhost:6201". "*" = mọi origin.
const originPatterns = (Deno.env.get('CORS_ORIGINS') ?? 'http://localhost:6201')
  .split(',')
  .map((o) => o.trim().replace(/\/$/, ''))
  .filter(Boolean)
  .map((o) => new RegExp('^' + o.split('*').map((s) => s.replace(/[.+?^${}()|[\]\\]/g, '\\$&')).join('.*') + '$', 'i'))

const isAllowedOrigin = (origin: string | null): origin is string =>
  !!origin && originPatterns.some((p) => p.test(origin))

function withCors(res: Response, origin: string | null): Response {
  if (!isAllowedOrigin(origin)) return res
  const headers = new Headers(res.headers)
  headers.set('Access-Control-Allow-Origin', origin)
  headers.append('Vary', 'Origin')
  return new Response(res.body, { status: res.status, statusText: res.statusText, headers })
}

Deno.serve(async (req) => {
  const origin = req.headers.get('Origin')

  if (req.method === 'OPTIONS') {
    const headers = new Headers({ Vary: 'Origin' })
    if (isAllowedOrigin(origin)) {
      headers.set('Access-Control-Allow-Origin', origin)
      headers.set('Access-Control-Allow-Methods', 'GET, POST, PUT, PATCH, DELETE, OPTIONS')
      headers.set(
        'Access-Control-Allow-Headers',
        req.headers.get('Access-Control-Request-Headers') ?? 'authorization, content-type',
      )
      headers.set('Access-Control-Max-Age', '86400')
    }
    return new Response(null, { status: 204, headers })
  }

  // Phòng khi gateway giữ nguyên tiền tố /functions/v1 trong đường dẫn.
  const url = new URL(req.url)
  if (url.pathname.startsWith('/functions/v1/')) {
    url.pathname = url.pathname.slice('/functions/v1'.length)
    req = new Request(url, req)
  }

  let res: Response
  try {
    res = await app.fetch(req)
  } catch (err) {
    res = toProblem(err)
  }
  return withCors(res, origin)
})
