import { type Context, Hono } from 'hono'
import { containsPattern, type Fragment, paged, sql, where } from '../lib/db.ts'
import { fieldError, notFound, validationError } from '../lib/errors.ts'
import { type AppEnv, requireAuth } from '../lib/security.ts'
import { clean, ENUMS, Fields, MESSAGES, readBody, readQuery, routeId } from '../lib/validation.ts'

type Stage = (typeof ENUMS.opportunityStage)[number]
type OpportunityDto = { id: string; customerId: string; ownerId: string | null } & Record<string, unknown>

// numeric được postgres.js trả về dạng chuỗi; ép sang float8 để JSON là số (tối đa 15 chữ số nên không mất chính xác).
const opportunityColumns = sql`
  o.id, o.opportunity_code AS "opportunityCode", o.name, o.customer_id AS "customerId",
  c.customer_code AS "customerCode", c.full_name AS "customerName",
  o.owner_id AS "ownerId", u.full_name AS "ownerName", o.stage, o.value::float8 AS value, o.probability,
  o.expected_close_date::text AS "expectedCloseDate", o.closed_at AS "closedAt", o.lost_reason AS "lostReason", o.notes,
  o.created_at AS "createdAt", o.created_by AS "createdBy", o.updated_at AS "updatedAt", o.updated_by AS "updatedBy"`

const opportunityTables = sql`
  opportunities o JOIN customers c ON c.id = o.customer_id LEFT JOIN users u ON u.id = o.owner_id`

const ORDER: Record<string, Fragment> = {
  'opportunitycode:asc': sql`o.opportunity_code ASC`,
  'opportunitycode:desc': sql`o.opportunity_code DESC`,
  'name:asc': sql`o.name ASC`,
  'name:desc': sql`o.name DESC`,
  'customername:asc': sql`c.full_name ASC`,
  'customername:desc': sql`c.full_name DESC`,
  'value:asc': sql`o.value ASC`,
  'value:desc': sql`o.value DESC`,
  'expectedclosedate:asc': sql`o.expected_close_date ASC`,
  'expectedclosedate:desc': sql`o.expected_close_date DESC`,
  'createdat:asc': sql`o.created_at ASC`,
}

/** Xác suất mặc định theo giai đoạn (đồng bộ với STAGE_PROBABILITY ở front-end). Won/Lost luôn là 100/0. */
const STAGE_PROBABILITY: Record<Stage, number> = {
  New: 10,
  Qualified: 25,
  Proposal: 50,
  Negotiation: 75,
  Won: 100,
  Lost: 0,
}

const isClosed = (stage: Stage) => stage === 'Won' || stage === 'Lost'

/** Cơ hội chưa bị xóa mềm. */
async function findOpportunity(id: string): Promise<OpportunityDto> {
  const [opportunity] = await sql<OpportunityDto[]>`
    SELECT ${opportunityColumns} FROM ${opportunityTables} WHERE o.id = ${id} AND o.is_deleted = false`
  if (!opportunity) throw notFound('Không tìm thấy cơ hội kinh doanh.')
  return opportunity
}

/** Đọc và validate dữ liệu cơ hội; current là bản ghi đang sửa (null khi tạo mới). */
async function readOpportunity(f: Fields, current: OpportunityDto | null) {
  const name = f.string('name', {
    required: 'Vui lòng nhập tên cơ hội.',
    maxLength: [200, 'Tên cơ hội tối đa 200 ký tự.'],
  })
  const customerId = f.guid('customerId', { required: 'Vui lòng chọn khách hàng.' })
  const ownerId = f.guid('ownerId')
  const stage = f.enumValue('stage', ENUMS.opportunityStage, { fallback: 'New' })!
  const value = f.integerInRange('value', 0, 999_999_999_999_999, MESSAGES.opportunityValue, 'Vui lòng nhập giá trị dự kiến.')
  const probability = f.integerInRange('probability', 0, 100, MESSAGES.probability)
  const expectedCloseDate = f.date('expectedCloseDate', { required: 'Vui lòng chọn ngày dự kiến chốt.' })
  const lostReason = f.string('lostReason', { maxLength: [500, 'Lý do thất bại tối đa 500 ký tự.'] })
  const notes = f.string('notes', { maxLength: [1000, 'Ghi chú tối đa 1000 ký tự.'] })
  f.throwIfInvalid()

  const errors: Record<string, string[]> = {}
  if (stage === 'Lost' && clean(lostReason) === null) errors.LostReason = ['Vui lòng nhập lý do thất bại.']
  // Chỉ kiểm tra khi thay đổi: cơ hội cũ vẫn sửa được dù khách hàng đã xóa hoặc người phụ trách đã bị khóa.
  if (customerId !== current?.customerId) {
    const [customer] = await sql`SELECT 1 FROM customers WHERE id = ${customerId} AND is_deleted = false`
    if (!customer) errors.CustomerId = ['Khách hàng không tồn tại hoặc đã bị xóa.']
  }
  if (ownerId !== null && ownerId !== current?.ownerId) {
    const [owner] = await sql`SELECT 1 FROM users WHERE id = ${ownerId} AND is_active = true`
    if (!owner) errors.OwnerId = ['Người phụ trách không tồn tại hoặc đã bị khóa.']
  }
  if (Object.keys(errors).length > 0) throw validationError(errors)

  return {
    name: name!.trim(),
    customerId: customerId!,
    ownerId,
    stage,
    value: value!,
    probability: isClosed(stage) ? STAGE_PROBABILITY[stage] : (probability ?? STAGE_PROBABILITY[stage]),
    expectedCloseDate: expectedCloseDate!,
    lostReason: stage === 'Lost' ? clean(lostReason) : null,
    notes: clean(notes),
  }
}

/** Bộ lọc dùng chung cho danh sách và thống kê. */
function readFilter(c: Context) {
  const q = readQuery(c)
  const stage = q.f.enumValue('stage', ENUMS.opportunityStage)
  const customerId = q.f.guid('customerId')
  const ownerId = q.f.guid('ownerId')
  q.f.throwIfInvalid()

  const conditions: Fragment[] = []
  if (q.search) {
    const p = containsPattern(q.search)
    conditions.push(sql`(o.opportunity_code ILIKE ${p} OR o.name ILIKE ${p} OR c.full_name ILIKE ${p}
                         OR c.customer_code ILIKE ${p})`)
  }
  if (stage) conditions.push(sql`o.stage = ${stage}`)
  if (customerId) conditions.push(sql`o.customer_id = ${customerId}`)
  if (ownerId) conditions.push(sql`o.owner_id = ${ownerId}`)
  return { q, filter: where(sql`o.is_deleted = false`, conditions) }
}

/** Quản lý cơ hội kinh doanh (Admin và Staff). */
export const opportunities = new Hono<AppEnv>()
  .use('*', requireAuth())

  .get('/', async (c) => {
    const { q, filter } = readFilter(c)
    const order = ORDER[`${q.sortBy}:${q.descending ? 'desc' : 'asc'}`] ??
      sql`o.created_at DESC, o.opportunity_code DESC`
    const [[{ count }], items] = await Promise.all([
      sql<{ count: number }[]>`SELECT count(*)::int AS count FROM ${opportunityTables} ${filter}`,
      sql<OpportunityDto[]>`SELECT ${opportunityColumns} FROM ${opportunityTables} ${filter}
                            ORDER BY ${order}, o.id LIMIT ${q.pageSize} OFFSET ${(q.page - 1) * q.pageSize}`,
    ])
    return c.json(paged(items, q.page, q.pageSize, count))
  })

  // Thống kê theo cùng bộ lọc với danh sách. weightedValue = tổng giá trị × xác suất của các cơ hội đang mở.
  .get('/summary', async (c) => {
    const { filter } = readFilter(c)
    const [summary] = await sql`
      SELECT count(*) FILTER (WHERE o.stage NOT IN ('Won', 'Lost'))::int AS "openCount",
             coalesce(sum(o.value) FILTER (WHERE o.stage NOT IN ('Won', 'Lost')), 0)::float8 AS "openValue",
             coalesce(round(sum(o.value * o.probability / 100) FILTER (WHERE o.stage NOT IN ('Won', 'Lost'))), 0)::float8
               AS "weightedValue",
             count(*) FILTER (WHERE o.stage = 'Won')::int AS "wonCount",
             coalesce(sum(o.value) FILTER (WHERE o.stage = 'Won'), 0)::float8 AS "wonValue",
             count(*) FILTER (WHERE o.stage = 'Lost')::int AS "lostCount"
      FROM ${opportunityTables} ${filter}`
    return c.json(summary)
  })

  // Danh sách người phụ trách cho ô chọn; Staff không gọi được /users nên chỉ trả các trường tối thiểu.
  .get('/owners', async (c) =>
    c.json(await sql`SELECT id, full_name AS "fullName", is_active AS "isActive" FROM users ORDER BY full_name, id`))

  .get('/:id', async (c) => c.json(await findOpportunity(routeId(c))))

  .post('/', async (c) => {
    const r = await readOpportunity(await readBody(c), null)
    const username = c.get('user').username
    const id = crypto.randomUUID()
    const [{ next }] = await sql<{ next: string }[]>`SELECT nextval('opportunity_code_seq')::text AS next`
    const code = `CH${next.padStart(6, '0')}`

    // Kiểm tra lại khách hàng ngay trong câu INSERT, phòng khi khách vừa bị xóa.
    const inserted = await sql`
      INSERT INTO opportunities (id, opportunity_code, name, customer_id, owner_id, stage, value, probability,
                                 expected_close_date, closed_at, lost_reason, notes,
                                 created_at, created_by, updated_at, updated_by, is_deleted)
      SELECT ${id}::uuid, ${code}::text, ${r.name}::text, c.id, ${r.ownerId}::uuid, ${r.stage}::text,
             ${r.value}::numeric, ${r.probability}::int, ${r.expectedCloseDate}::date,
             CASE WHEN ${isClosed(r.stage)}::boolean THEN now() END, ${r.lostReason}::text, ${r.notes}::text,
             now(), ${username}::text, now(), ${username}::text, false
      FROM customers c WHERE c.id = ${r.customerId} AND c.is_deleted = false
      RETURNING id`
    if (inserted.length === 0) throw fieldError('CustomerId', 'Khách hàng không tồn tại hoặc đã bị xóa.')
    c.header('Location', new URL(`${c.req.path}/${id}`, c.req.url).toString())
    return c.json(await findOpportunity(id), 201)
  })

  .put('/:id', async (c) => {
    const id = routeId(c)
    const f = await readBody(c)
    const r = await readOpportunity(f, await findOpportunity(id))

    // Giữ nguyên closed_at nếu giai đoạn không đổi; mở lại cơ hội thì xóa closed_at.
    await sql`
      UPDATE opportunities SET name = ${r.name}, customer_id = ${r.customerId}, owner_id = ${r.ownerId},
             value = ${r.value}::numeric, probability = ${r.probability}::int,
             expected_close_date = ${r.expectedCloseDate}::date,
             closed_at = CASE WHEN NOT ${isClosed(r.stage)}::boolean THEN NULL
                              WHEN stage = ${r.stage}::text THEN closed_at ELSE now() END,
             stage = ${r.stage}::text, lost_reason = ${r.lostReason}, notes = ${r.notes},
             updated_at = now(), updated_by = ${c.get('user').username}
      WHERE id = ${id} AND is_deleted = false`
    return c.json(await findOpportunity(id))
  })

  .delete('/:id', async (c) => {
    const id = routeId(c)
    await findOpportunity(id)
    await sql`UPDATE opportunities SET is_deleted = true, updated_at = now(), updated_by = ${c.get('user').username}
              WHERE id = ${id}`
    return c.body(null, 204)
  })
