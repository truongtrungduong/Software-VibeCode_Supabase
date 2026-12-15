import postgres from 'postgres'

// SUPABASE_DB_URL được Supabase tự cấp cho Edge Function. DATABASE_URL dùng để ghi đè
// (ví dụ chuỗi kết nối pooler, hoặc PostgreSQL local khi chạy thử bằng Deno).
const url = Deno.env.get('DATABASE_URL') ?? Deno.env.get('SUPABASE_DB_URL')
if (!url) throw new Error('Thiếu biến môi trường SUPABASE_DB_URL (hoặc DATABASE_URL).')

// prepare: false để dùng được cả với connection pooler ở chế độ transaction.
export const sql = postgres(url, { prepare: false, max: 3, idle_timeout: 20, connect_timeout: 10 })

export type Fragment = postgres.PendingQuery<postgres.Row[]>

/** Ghép các điều kiện bằng AND sau một điều kiện gốc. */
export function where(base: Fragment, conditions: Fragment[]): Fragment {
  return conditions.reduce((acc, c) => sql`${acc} AND ${c}`, sql`WHERE ${base}`)
}

/** Mẫu ILIKE "%từ khóa%" với ký tự đặc biệt đã được escape. */
export function containsPattern(term: string): string {
  return '%' + term.trim().replace(/\\/g, '\\\\').replace(/%/g, '\\%').replace(/_/g, '\\_') + '%'
}

export interface PagedResult<T> {
  items: T[]
  page: number
  pageSize: number
  totalCount: number
  totalPages: number
}

export function paged<T>(items: T[], page: number, pageSize: number, totalCount: number): PagedResult<T> {
  return { items, page, pageSize, totalCount, totalPages: pageSize === 0 ? 0 : Math.ceil(totalCount / pageSize) }
}
