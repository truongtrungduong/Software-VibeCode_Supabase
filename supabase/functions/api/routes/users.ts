import { Hono } from 'hono'
import { containsPattern, type Fragment, paged, sql, where } from '../lib/db.ts'
import { conflict, forbidden, notFound } from '../lib/errors.ts'
import { type AppEnv, hashPassword, requireAuth, type UserRole } from '../lib/security.ts'
import { clean, ENUMS, Fields, MESSAGES, PATTERNS, readBody, readQuery, routeId } from '../lib/validation.ts'

export interface UserDto {
  id: string
  username: string
  fullName: string
  email: string
  phone: string | null
  role: UserRole
  isActive: boolean
  lastLoginAt: Date | null
  createdAt: Date
  updatedAt: Date
}

export const userColumns = sql`
  id, username, full_name AS "fullName", email, phone, role, is_active AS "isActive",
  last_login_at AS "lastLoginAt", created_at AS "createdAt", updated_at AS "updatedAt"`

export async function findUser(id: string): Promise<UserDto> {
  const [user] = await sql<UserDto[]>`SELECT ${userColumns} FROM users WHERE id = ${id}`
  if (!user) throw notFound('Không tìm thấy người dùng.')
  return user
}

const ORDER: Record<string, Fragment> = {
  'username:asc': sql`username ASC`,
  'username:desc': sql`username DESC`,
  'fullname:asc': sql`full_name ASC`,
  'fullname:desc': sql`full_name DESC`,
  'lastloginat:asc': sql`last_login_at ASC`,
  'lastloginat:desc': sql`last_login_at DESC`,
  'createdat:asc': sql`created_at ASC`,
}

/** Các trường chung khi tạo và cập nhật người dùng. */
function readUpsert(f: Fields) {
  const fullName = f.string('fullName', {
    required: 'Vui lòng nhập họ tên.',
    maxLength: [100, 'Họ tên tối đa 100 ký tự.'],
  })
  const email = f.string('email', {
    required: 'Vui lòng nhập email.',
    email: true,
    maxLength: [100, 'Email tối đa 100 ký tự.'],
  })
  const phone = f.string('phone', { pattern: [PATTERNS.phone, MESSAGES.phone] })
  const role = f.enumValue('role', ENUMS.userRole, { required: 'Vui lòng chọn vai trò.' })
  const isActive = f.boolean('isActive', { fallback: true })!
  return { fullName: fullName ?? '', email: email ?? '', phone, role: role!, isActive }
}

/** Không cho phép hệ thống mất quản trị viên đang hoạt động cuối cùng. */
async function ensureNotLastAdmin(user: UserDto, stillActiveAdmin: boolean) {
  const isActiveAdmin = user.role === 'Admin' && user.isActive
  if (!isActiveAdmin || stillActiveAdmin) return
  const [{ count }] = await sql<{ count: number }[]>`
    SELECT count(*)::int AS count FROM users WHERE role = 'Admin' AND is_active = true`
  if (count <= 1) throw conflict('Hệ thống phải còn ít nhất một quản trị viên đang hoạt động.')
}

async function emailExists(email: string, excludeId: string | null) {
  const rows = excludeId
    ? await sql`SELECT 1 FROM users WHERE email = ${email} AND id <> ${excludeId} LIMIT 1`
    : await sql`SELECT 1 FROM users WHERE email = ${email} LIMIT 1`
  return rows.length > 0
}

/** Quản lý người sử dụng (chỉ Admin). */
export const users = new Hono<AppEnv>()
  .use('*', requireAuth(true))

  .get('/', async (c) => {
    const q = readQuery(c)
    const role = q.f.enumValue('role', ENUMS.userRole)
    const isActive = q.f.boolean('isActive')
    q.f.throwIfInvalid()

    const conditions: Fragment[] = []
    if (q.search) {
      const p = containsPattern(q.search)
      conditions.push(sql`(username ILIKE ${p} OR full_name ILIKE ${p} OR email ILIKE ${p})`)
    }
    if (role) conditions.push(sql`role = ${role}`)
    if (isActive !== null) conditions.push(sql`is_active = ${isActive}`)
    const filter = where(sql`true`, conditions)
    const order = ORDER[`${q.sortBy}:${q.descending ? 'desc' : 'asc'}`] ?? sql`created_at DESC`

    const [[{ count }], items] = await Promise.all([
      sql<{ count: number }[]>`SELECT count(*)::int AS count FROM users ${filter}`,
      sql<UserDto[]>`SELECT ${userColumns} FROM users ${filter}
                     ORDER BY ${order}, id LIMIT ${q.pageSize} OFFSET ${(q.page - 1) * q.pageSize}`,
    ])
    return c.json(paged(items, q.page, q.pageSize, count))
  })

  .get('/:id', async (c) => c.json(await findUser(routeId(c))))

  .post('/', async (c) => {
    const f = await readBody(c)
    const username = f.string('username', {
      required: 'Vui lòng nhập tên đăng nhập.',
      pattern: [PATTERNS.username, MESSAGES.username],
    })
    const password = f.string('password', {
      required: 'Vui lòng nhập mật khẩu.',
      pattern: [PATTERNS.password, MESSAGES.password],
    })
    const r = readUpsert(f)
    f.throwIfInvalid()

    const name = username!.trim().toLowerCase()
    const email = r.email.trim().toLowerCase()
    const [taken] = await sql`SELECT 1 FROM users WHERE username = ${name}`
    if (taken) throw conflict(`Tên đăng nhập '${name}' đã tồn tại.`)
    if (await emailExists(email, null)) throw conflict(`Email '${email}' đã được sử dụng.`)

    const [user] = await sql<UserDto[]>`
      INSERT INTO users (id, username, password_hash, full_name, email, phone, role, is_active, created_at, updated_at)
      VALUES (${crypto.randomUUID()}, ${name}, ${await hashPassword(password!)}, ${r.fullName.trim()}, ${email},
              ${clean(r.phone)}, ${r.role}, ${r.isActive}, now(), now())
      RETURNING ${userColumns}`
    c.header('Location', new URL(`${c.req.path}/${user.id}`, c.req.url).toString())
    return c.json(user, 201)
  })

  .put('/:id', async (c) => {
    const id = routeId(c)
    const f = await readBody(c)
    const r = readUpsert(f)
    f.throwIfInvalid()

    const user = await findUser(id)
    const email = r.email.trim().toLowerCase()
    if (await emailExists(email, id)) throw conflict(`Email '${email}' đã được sử dụng.`)

    const self = id === c.get('user').id
    if (self && (r.role !== user.role || !r.isActive)) {
      throw forbidden('Bạn không thể thay đổi vai trò hoặc khóa chính tài khoản của mình.')
    }
    await ensureNotLastAdmin(user, r.role === 'Admin' && r.isActive)

    const [updated] = await sql<UserDto[]>`
      UPDATE users SET full_name = ${r.fullName.trim()}, email = ${email}, phone = ${clean(r.phone)},
                       role = ${r.role}, is_active = ${r.isActive}, updated_at = now()
      WHERE id = ${id} RETURNING ${userColumns}`
    return c.json(updated)
  })

  .patch('/:id/status', async (c) => {
    const id = routeId(c)
    const f = await readBody(c)
    const isActive = f.boolean('isActive', { required: 'Vui lòng chọn trạng thái.' })
    f.throwIfInvalid()

    const user = await findUser(id)
    if (id === c.get('user').id && !isActive) throw forbidden('Bạn không thể tự khóa tài khoản của mình.')
    await ensureNotLastAdmin(user, user.role === 'Admin' && isActive!)

    const [updated] = await sql<UserDto[]>`
      UPDATE users SET is_active = ${isActive!}, updated_at = now() WHERE id = ${id} RETURNING ${userColumns}`
    return c.json(updated)
  })

  .post('/:id/reset-password', async (c) => {
    const id = routeId(c)
    const f = await readBody(c)
    const newPassword = f.string('newPassword', {
      required: 'Vui lòng nhập mật khẩu mới.',
      pattern: [PATTERNS.password, MESSAGES.password],
    })
    f.throwIfInvalid()

    await findUser(id)
    await sql`UPDATE users SET password_hash = ${await hashPassword(newPassword!)}, updated_at = now() WHERE id = ${id}`
    return c.body(null, 204)
  })

  .delete('/:id', async (c) => {
    const id = routeId(c)
    const user = await findUser(id)
    if (id === c.get('user').id) throw forbidden('Bạn không thể xóa chính tài khoản của mình.')
    await ensureNotLastAdmin(user, false)

    await sql`DELETE FROM users WHERE id = ${id}`
    return c.body(null, 204)
  })
