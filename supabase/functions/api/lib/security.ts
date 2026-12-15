import bcrypt from 'bcryptjs'
import type { MiddlewareHandler } from 'hono'
import { jwtVerify, SignJWT } from 'jose'
import { sql } from './db.ts'
import { forbidden, unauthorized } from './errors.ts'
import { isGuid } from './validation.ts'

export type UserRole = 'Admin' | 'Staff'

export interface CurrentUser {
  id: string
  username: string
  role: UserRole
}

export type AppEnv = { Variables: { user: CurrentUser } }

const jwtKey = Deno.env.get('JWT_KEY') ?? ''
if (jwtKey.length < 32) throw new Error('JWT_KEY phải có ít nhất 32 ký tự.')
const key = new TextEncoder().encode(jwtKey)
const issuer = Deno.env.get('JWT_ISSUER') ?? 'CustomerMgmt'
const audience = Deno.env.get('JWT_AUDIENCE') ?? 'CustomerMgmt.Client'
const expiresMinutes = Number(Deno.env.get('JWT_EXPIRES_MINUTES') ?? 480)

export async function createToken(user: { id: string; username: string; role: UserRole }) {
  const expiresAt = new Date(Date.now() + expiresMinutes * 60_000)
  const token = await new SignJWT({ name: user.username, role: user.role })
    .setProtectedHeader({ alg: 'HS256', typ: 'JWT' })
    .setSubject(user.id)
    .setJti(crypto.randomUUID())
    .setIssuer(issuer)
    .setAudience(audience)
    .setExpirationTime(Math.floor(expiresAt.getTime() / 1000))
    .sign(key)
  return { token, expiresAt }
}

export const hashPassword = (password: string) => bcrypt.hash(password, 11)

export async function verifyPassword(password: string, hash: string): Promise<boolean> {
  try {
    return await bcrypt.compare(password, hash)
  } catch {
    return false
  }
}

const SESSION_EXPIRED = 'Bạn chưa đăng nhập hoặc phiên đăng nhập đã hết hạn.'

/**
 * Xác thực Bearer token. Token chỉ còn hiệu lực khi tài khoản vẫn tồn tại, đang hoạt động
 * và vai trò không đổi (đổi vai trò hoặc khóa tài khoản làm token mất hiệu lực ngay).
 */
async function authenticate(header: string | undefined): Promise<CurrentUser> {
  const token = header?.match(/^Bearer\s+(.+)$/i)?.[1]
  if (!token) throw unauthorized(SESSION_EXPIRED)

  let payload
  try {
    ;({ payload } = await jwtVerify(token, key, { issuer, audience, algorithms: ['HS256'], clockTolerance: 60 }))
  } catch {
    throw unauthorized(SESSION_EXPIRED)
  }
  if (!isGuid(payload.sub)) throw unauthorized(SESSION_EXPIRED)

  const [user] = await sql<{ id: string; username: string; role: UserRole; isActive: boolean }[]>`
    SELECT id, username, role, is_active AS "isActive" FROM users WHERE id = ${payload.sub}`
  if (!user || !user.isActive || payload.role !== user.role) throw unauthorized(SESSION_EXPIRED)

  return { id: user.id, username: user.username, role: user.role }
}

/** Yêu cầu đăng nhập; adminOnly thì chỉ cho vai trò Admin. */
export const requireAuth =
  (adminOnly = false): MiddlewareHandler<AppEnv> =>
  async (c, next) => {
    const user = await authenticate(c.req.header('Authorization'))
    if (adminOnly && user.role !== 'Admin') throw forbidden('Bạn không có quyền thực hiện chức năng này.')
    c.set('user', user)
    await next()
  }
