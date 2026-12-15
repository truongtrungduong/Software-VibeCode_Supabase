import { Hono } from 'hono'
import { sql } from '../lib/db.ts'
import { fieldError, unauthorized } from '../lib/errors.ts'
import { type AppEnv, createToken, hashPassword, requireAuth, verifyPassword } from '../lib/security.ts'
import { MESSAGES, PATTERNS, readBody } from '../lib/validation.ts'
import { type UserDto, userColumns } from './users.ts'

type UserWithHash = UserDto & { passwordHash: string }

async function currentUserWithHash(id: string): Promise<UserWithHash> {
  const [user] = await sql<UserWithHash[]>`
    SELECT ${userColumns}, password_hash AS "passwordHash" FROM users WHERE id = ${id}`
  if (!user || !user.isActive) throw unauthorized('Tài khoản không tồn tại hoặc đã bị khóa.')
  return user
}

const withoutHash = ({ passwordHash: _, ...dto }: UserWithHash): UserDto => dto

/** Đăng nhập và thông tin tài khoản hiện tại. */
export const auth = new Hono<AppEnv>()
  .post('/login', async (c) => {
    const f = await readBody(c)
    const username = f.string('username', { required: 'Vui lòng nhập tên đăng nhập.' })
    const password = f.string('password', { required: 'Vui lòng nhập mật khẩu.' })
    f.throwIfInvalid()

    const [user] = await sql<UserWithHash[]>`
      SELECT ${userColumns}, password_hash AS "passwordHash" FROM users
      WHERE username = ${username!.trim().toLowerCase()}`
    if (!user || !(await verifyPassword(password!, user.passwordHash))) {
      throw unauthorized('Tên đăng nhập hoặc mật khẩu không đúng.')
    }
    if (!user.isActive) throw unauthorized('Tài khoản đã bị khóa. Vui lòng liên hệ quản trị viên.')

    const [{ lastLoginAt }] = await sql<{ lastLoginAt: Date }[]>`
      UPDATE users SET last_login_at = now() WHERE id = ${user.id} RETURNING last_login_at AS "lastLoginAt"`
    const { token, expiresAt } = await createToken(user)
    return c.json({ accessToken: token, expiresAt, user: { ...withoutHash(user), lastLoginAt } })
  })

  .get('/me', requireAuth(), async (c) => c.json(withoutHash(await currentUserWithHash(c.get('user').id))))

  .post('/change-password', requireAuth(), async (c) => {
    const f = await readBody(c)
    const currentPassword = f.string('currentPassword', { required: 'Vui lòng nhập mật khẩu hiện tại.' })
    const newPassword = f.string('newPassword', {
      required: 'Vui lòng nhập mật khẩu mới.',
      pattern: [PATTERNS.password, MESSAGES.password],
    })
    f.throwIfInvalid()

    const user = await currentUserWithHash(c.get('user').id)
    if (!(await verifyPassword(currentPassword!, user.passwordHash))) {
      throw fieldError('CurrentPassword', 'Mật khẩu hiện tại không đúng.')
    }
    if (currentPassword === newPassword) {
      throw fieldError('NewPassword', 'Mật khẩu mới phải khác mật khẩu hiện tại.')
    }

    await sql`UPDATE users SET password_hash = ${await hashPassword(newPassword!)}, updated_at = now()
              WHERE id = ${user.id}`
    return c.body(null, 204)
  })
