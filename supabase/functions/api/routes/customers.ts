import { Hono } from 'hono'
import { containsPattern, type Fragment, paged, sql, where } from '../lib/db.ts'
import { conflict, notFound, validationError } from '../lib/errors.ts'
import { type AppEnv, requireAuth } from '../lib/security.ts'
import { clean, ENUMS, Fields, MESSAGES, PATTERNS, readBody, readQuery, routeId } from '../lib/validation.ts'

const customerColumns = sql`
  id, customer_code AS "customerCode", customer_type AS "customerType", full_name AS "fullName",
  tax_code AS "taxCode", id_number AS "idNumber", gender, date_of_birth::text AS "dateOfBirth",
  email, phone, address, ward, province, contact_person AS "contactPerson", source, status, notes,
  created_at AS "createdAt", created_by AS "createdBy", updated_at AS "updatedAt", updated_by AS "updatedBy"`

type CustomerDto = { id: string } & Record<string, unknown>

const ORDER: Record<string, Fragment> = {
  'customercode:asc': sql`customer_code ASC`,
  'customercode:desc': sql`customer_code DESC`,
  'fullname:asc': sql`full_name ASC`,
  'fullname:desc': sql`full_name DESC`,
  'province:asc': sql`province ASC`,
  'province:desc': sql`province DESC`,
  'updatedat:asc': sql`updated_at ASC`,
  'updatedat:desc': sql`updated_at DESC`,
  'createdat:asc': sql`created_at ASC`,
}

/** Khách hàng chưa bị xóa mềm. */
async function findCustomer(id: string): Promise<CustomerDto> {
  const [customer] = await sql<CustomerDto[]>`
    SELECT ${customerColumns} FROM customers WHERE id = ${id} AND is_deleted = false`
  if (!customer) throw notFound('Không tìm thấy khách hàng.')
  return customer
}

/** Ngày hiện tại theo giờ Việt Nam, dạng yyyy-MM-dd. */
function todayInVietnam(): string {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Ho_Chi_Minh' }).format(new Date())
}

function minusYears(date: string, years: number): string {
  const [y, m, d] = date.split('-').map(Number)
  const year = y - years
  const leap = (year % 4 === 0 && year % 100 !== 0) || year % 400 === 0
  const day = m === 2 && d === 29 && !leap ? 28 : d
  return `${String(year).padStart(4, '0')}-${String(m).padStart(2, '0')}-${String(day).padStart(2, '0')}`
}

/** Đọc dữ liệu khách hàng từ body, validate từng trường rồi áp dụng quy tắc nghiệp vụ. */
async function readCustomer(f: Fields, id: string | null) {
  const customerType = f.enumValue('customerType', ENUMS.customerType, { required: 'Vui lòng chọn loại khách hàng.' })
  const fullName = f.string('fullName', {
    required: 'Vui lòng nhập tên khách hàng.',
    maxLength: [200, 'Tên khách hàng tối đa 200 ký tự.'],
  })
  const taxCode = f.string('taxCode', { pattern: [PATTERNS.taxCode, MESSAGES.taxCode] })
  const idNumber = f.string('idNumber', { pattern: [PATTERNS.idNumber, MESSAGES.idNumber] })
  const gender = f.enumValue('gender', ENUMS.gender)
  const dateOfBirth = f.date('dateOfBirth')
  const email = f.string('email', { email: true, maxLength: [100, 'Email tối đa 100 ký tự.'] })
  const phone = f.string('phone', {
    required: 'Vui lòng nhập số điện thoại.',
    pattern: [PATTERNS.phone, MESSAGES.phone],
  })
  const address = f.string('address', { maxLength: [255, 'Địa chỉ tối đa 255 ký tự.'] })
  const ward = f.string('ward', { maxLength: [100, 'Phường/xã tối đa 100 ký tự.'] })
  const province = f.string('province', { maxLength: [100, 'Tỉnh/thành phố tối đa 100 ký tự.'] })
  const contactPerson = f.string('contactPerson', { maxLength: [100, 'Người liên hệ tối đa 100 ký tự.'] })
  const source = f.enumValue('source', ENUMS.customerSource, { fallback: 'Other' })!
  const status = f.enumValue('status', ENUMS.customerStatus, { fallback: 'Active' })!
  const notes = f.string('notes', { maxLength: [1000, 'Ghi chú tối đa 1000 ký tự.'] })
  f.throwIfInvalid()

  // Quy tắc nghiệp vụ phụ thuộc nhiều trường hoặc dữ liệu trong DB.
  const errors: Record<string, string[]> = {}
  const cleanTaxCode = clean(taxCode)
  if (customerType === 'Business' && cleanTaxCode === null) {
    errors.TaxCode = ['Khách hàng doanh nghiệp bắt buộc có mã số thuế.']
  }
  if (dateOfBirth) {
    const today = todayInVietnam()
    if (dateOfBirth > today) errors.DateOfBirth = ['Ngày sinh không được lớn hơn ngày hiện tại.']
    else if (dateOfBirth < minusYears(today, 120)) errors.DateOfBirth = ['Ngày sinh không hợp lệ.']
  }
  if (Object.keys(errors).length > 0) throw validationError(errors)

  if (cleanTaxCode !== null) {
    const [exists] = id
      ? await sql`SELECT 1 FROM customers WHERE tax_code = ${cleanTaxCode} AND id <> ${id} AND is_deleted = false`
      : await sql`SELECT 1 FROM customers WHERE tax_code = ${cleanTaxCode} AND is_deleted = false`
    if (exists) throw conflict(`Mã số thuế '${cleanTaxCode}' đã tồn tại.`)
  }

  // Thông tin cá nhân chỉ áp dụng cho khách cá nhân; người liên hệ chỉ cho doanh nghiệp.
  const isBusiness = customerType === 'Business'
  return {
    customerType: customerType!,
    fullName: fullName!.trim(),
    taxCode: cleanTaxCode,
    idNumber: isBusiness ? null : clean(idNumber),
    gender: isBusiness ? null : gender,
    dateOfBirth: isBusiness ? null : dateOfBirth,
    contactPerson: isBusiness ? clean(contactPerson) : null,
    email: clean(email)?.toLowerCase() ?? null,
    phone: phone!.trim(),
    address: clean(address),
    ward: clean(ward),
    province: clean(province),
    source,
    status,
    notes: clean(notes),
  }
}

/** Quản lý khách hàng (Admin và Staff). */
export const customers = new Hono<AppEnv>()
  .use('*', requireAuth())

  .get('/', async (c) => {
    const q = readQuery(c)
    const customerType = q.f.enumValue('customerType', ENUMS.customerType)
    const status = q.f.enumValue('status', ENUMS.customerStatus)
    const province = clean(q.f.string('province'))
    q.f.throwIfInvalid()

    const conditions: Fragment[] = []
    if (q.search) {
      const p = containsPattern(q.search)
      conditions.push(sql`(customer_code ILIKE ${p} OR full_name ILIKE ${p} OR phone ILIKE ${p}
                           OR email ILIKE ${p} OR tax_code ILIKE ${p})`)
    }
    if (customerType) conditions.push(sql`customer_type = ${customerType}`)
    if (status) conditions.push(sql`status = ${status}`)
    if (province) conditions.push(sql`province = ${province}`)
    const filter = where(sql`is_deleted = false`, conditions)
    const order = ORDER[`${q.sortBy}:${q.descending ? 'desc' : 'asc'}`] ?? sql`created_at DESC, customer_code DESC`

    const [[{ count }], items] = await Promise.all([
      sql<{ count: number }[]>`SELECT count(*)::int AS count FROM customers ${filter}`,
      sql<CustomerDto[]>`SELECT ${customerColumns} FROM customers ${filter}
                         ORDER BY ${order}, id LIMIT ${q.pageSize} OFFSET ${(q.page - 1) * q.pageSize}`,
    ])
    return c.json(paged(items, q.page, q.pageSize, count))
  })

  .get('/:id', async (c) => c.json(await findCustomer(routeId(c))))

  .post('/', async (c) => {
    const r = await readCustomer(await readBody(c), null)
    const username = c.get('user').username
    const [{ next }] = await sql<{ next: string }[]>`SELECT nextval('customer_code_seq')::text AS next`
    const code = `KH${next.padStart(6, '0')}`

    const [customer] = await sql<CustomerDto[]>`
      INSERT INTO customers (id, customer_code, customer_type, full_name, tax_code, id_number, gender, date_of_birth,
                             email, phone, address, ward, province, contact_person, source, status, notes,
                             created_at, created_by, updated_at, updated_by, is_deleted)
      VALUES (${crypto.randomUUID()}, ${code}, ${r.customerType}, ${r.fullName}, ${r.taxCode}, ${r.idNumber},
              ${r.gender}, ${r.dateOfBirth}::date, ${r.email}, ${r.phone}, ${r.address}, ${r.ward}, ${r.province},
              ${r.contactPerson}, ${r.source}, ${r.status}, ${r.notes}, now(), ${username}, now(), ${username}, false)
      RETURNING ${customerColumns}`
    c.header('Location', new URL(`${c.req.path}/${customer.id}`, c.req.url).toString())
    return c.json(customer, 201)
  })

  .put('/:id', async (c) => {
    const id = routeId(c)
    const f = await readBody(c)
    await findCustomer(id)
    const r = await readCustomer(f, id)

    const [customer] = await sql<CustomerDto[]>`
      UPDATE customers SET customer_type = ${r.customerType}, full_name = ${r.fullName}, tax_code = ${r.taxCode},
             id_number = ${r.idNumber}, gender = ${r.gender}, date_of_birth = ${r.dateOfBirth}::date,
             email = ${r.email}, phone = ${r.phone}, address = ${r.address}, ward = ${r.ward},
             province = ${r.province}, contact_person = ${r.contactPerson}, source = ${r.source},
             status = ${r.status}, notes = ${r.notes}, updated_at = now(), updated_by = ${c.get('user').username}
      WHERE id = ${id} AND is_deleted = false
      RETURNING ${customerColumns}`
    return c.json(customer)
  })

  .delete('/:id', async (c) => {
    const id = routeId(c)
    await findCustomer(id)
    const [{ count }] = await sql<{ count: number }[]>`
      SELECT count(*)::int AS count FROM opportunities
      WHERE customer_id = ${id} AND is_deleted = false AND stage NOT IN ('Won', 'Lost')`
    if (count > 0) throw conflict(`Không thể xóa: khách hàng còn ${count} cơ hội kinh doanh đang mở.`)

    await sql`UPDATE customers SET is_deleted = true, updated_at = now(), updated_by = ${c.get('user').username}
              WHERE id = ${id}`
    return c.body(null, 204)
  })
