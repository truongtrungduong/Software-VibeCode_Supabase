import type { Context } from 'hono'
import { AppError, fieldError, validationError } from './errors.ts'

// Giữ đồng bộ với frontend/src/constants.ts (PATTERNS / MESSAGES).
export const PATTERNS = {
  username: /^[a-zA-Z0-9_.]{3,50}$/,
  password: /^(?=.*[a-z])(?=.*[A-Z])(?=.*\d).{8,100}$/,
  phone: /^(0|\+84)\d{9,10}$/,
  taxCode: /^\d{10}(-\d{3})?$/,
  idNumber: /^\d{12}$/,
}

export const MESSAGES = {
  username: 'Tên đăng nhập 3–50 ký tự, chỉ gồm chữ, số, dấu _ hoặc dấu chấm.',
  password: 'Mật khẩu tối thiểu 8 ký tự, gồm chữ hoa, chữ thường và chữ số.',
  phone: 'Số điện thoại không hợp lệ (bắt đầu bằng 0 hoặc +84, 10–11 chữ số).',
  taxCode: 'Mã số thuế gồm 10 chữ số hoặc 10 chữ số kèm -XXX.',
  idNumber: 'Số CCCD gồm 12 chữ số.',
  email: 'Email không hợp lệ.',
  opportunityValue: 'Giá trị phải là số nguyên từ 0 đến 999.999.999.999.999 đồng.',
  probability: 'Xác suất phải là số nguyên từ 0 đến 100.',
}

export const ENUMS = {
  userRole: ['Admin', 'Staff'] as const,
  customerType: ['Individual', 'Business'] as const,
  gender: ['Male', 'Female', 'Other'] as const,
  customerStatus: ['Active', 'Inactive', 'Potential'] as const,
  customerSource: ['Website', 'Referral', 'Event', 'Other'] as const,
  opportunityStage: ['New', 'Qualified', 'Proposal', 'Negotiation', 'Won', 'Lost'] as const,
}

const INVALID = 'Giá trị không hợp lệ.'
const pascal = (field: string) => field.charAt(0).toUpperCase() + field.slice(1)

/** Cắt khoảng trắng; chuỗi rỗng thành null. */
export const clean = (value: string | null | undefined): string | null =>
  value == null || value.trim() === '' ? null : value.trim()

/** Email hợp lệ: đúng một '@', không ở đầu hoặc cuối, không xuống dòng. */
const isEmail = (v: string) => {
  if (/[\r\n]/.test(v)) return false
  const i = v.indexOf('@')
  return i > 0 && i !== v.length - 1 && i === v.lastIndexOf('@')
}

interface StringRules {
  required?: string
  maxLength?: [number, string]
  pattern?: [RegExp, string]
  email?: boolean
}

/**
 * Đọc và validate từng trường của body JSON / query string, gom lỗi theo tên trường (PascalCase)
 * (front-end ánh xạ lỗi vào ô nhập bằng applyFormErrors). Tên trường không phân biệt hoa thường.
 */
export class Fields {
  readonly errors: Record<string, string[]> = {}
  private readonly values = new Map<string, unknown>()

  constructor(source: Record<string, unknown>) {
    for (const [k, v] of Object.entries(source)) this.values.set(k.toLowerCase(), v)
  }

  private raw(field: string): unknown {
    return this.values.get(field.toLowerCase())
  }

  add(field: string, message: string) {
    ;(this.errors[pascal(field)] ??= []).push(message)
  }

  string(field: string, rules: StringRules = {}): string | null {
    const v = this.raw(field)
    if (v === undefined || v === null) {
      if (rules.required) this.add(field, rules.required)
      return null
    }
    if (typeof v !== 'string') {
      this.add(field, INVALID)
      return null
    }
    if (rules.required && v.trim() === '') {
      this.add(field, rules.required)
      return v
    }
    if (rules.maxLength && v.length > rules.maxLength[0]) this.add(field, rules.maxLength[1])
    if (rules.pattern && v !== '' && !rules.pattern[0].test(v)) this.add(field, rules.pattern[1])
    if (rules.email && !isEmail(v)) this.add(field, MESSAGES.email)
    return v
  }

  /** Enum dạng chuỗi (không phân biệt hoa thường) hoặc số thứ tự. */
  enumValue<T extends string>(field: string, allowed: readonly T[], opts: { required?: string; fallback?: T } = {}): T | null {
    const v = this.raw(field)
    if (v === undefined || v === null || v === '') {
      if (opts.required) this.add(field, opts.required)
      return opts.fallback ?? null
    }
    const found =
      typeof v === 'string'
        ? allowed.find((a) => a.toLowerCase() === v.trim().toLowerCase())
        : typeof v === 'number' && Number.isInteger(v)
          ? allowed[v]
          : undefined
    if (!found) {
      this.add(field, INVALID)
      return opts.fallback ?? null
    }
    return found
  }

  boolean(field: string, opts: { required?: string; fallback?: boolean } = {}): boolean | null {
    const v = this.raw(field)
    if (v === undefined || v === null || v === '') {
      if (opts.required) this.add(field, opts.required)
      return opts.fallback ?? null
    }
    if (typeof v === 'boolean') return v
    if (typeof v === 'string' && /^(true|false)$/i.test(v.trim())) return v.trim().toLowerCase() === 'true'
    this.add(field, INVALID)
    return opts.fallback ?? null
  }

  /** Ngày dạng yyyy-MM-dd. */
  date(field: string, opts: { required?: string } = {}): string | null {
    const v = this.raw(field)
    if (v === undefined || v === null || v === '') {
      if (opts.required) this.add(field, opts.required)
      return null
    }
    if (typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v)) {
      const d = new Date(`${v}T00:00:00Z`)
      if (!Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === v) return v
    }
    this.add(field, INVALID)
    return null
  }

  /** Số nguyên (tham số query). */
  integer(field: string, fallback: number): number {
    const v = this.raw(field)
    if (v === undefined || v === null || v === '') return fallback
    const n = typeof v === 'number' ? v : Number(String(v).trim())
    if (!Number.isInteger(n)) {
      this.add(field, INVALID)
      return fallback
    }
    return n
  }

  /** Số nguyên trong khoảng [min, max] (body JSON); để trống trả về null. */
  integerInRange(field: string, min: number, max: number, message: string, required?: string): number | null {
    const v = this.raw(field)
    if (v === undefined || v === null || v === '') {
      if (required) this.add(field, required)
      return null
    }
    if (typeof v !== 'number' || !Number.isInteger(v) || v < min || v > max) {
      this.add(field, message)
      return null
    }
    return v
  }

  /** Khóa tham chiếu dạng UUID; để trống trả về null. */
  guid(field: string, opts: { required?: string } = {}): string | null {
    const v = this.raw(field)
    if (v === undefined || v === null || v === '') {
      if (opts.required) this.add(field, opts.required)
      return null
    }
    if (typeof v !== 'string' || !isGuid(v)) {
      this.add(field, INVALID)
      return null
    }
    return v.toLowerCase()
  }

  throwIfInvalid() {
    if (Object.keys(this.errors).length > 0) throw validationError(this.errors)
  }
}

/** Đọc body JSON của request; body phải là một object. */
export async function readBody(c: Context): Promise<Fields> {
  let body: unknown
  try {
    body = await c.req.json()
  } catch {
    throw fieldError('$', 'Nội dung yêu cầu không phải JSON hợp lệ.')
  }
  if (body === null || typeof body !== 'object' || Array.isArray(body)) {
    throw fieldError('$', 'Nội dung yêu cầu không hợp lệ.')
  }
  return new Fields(body as Record<string, unknown>)
}

/** Tham số query (page, pageSize, search, sortBy, sortDir và bộ lọc). */
export function readQuery(c: Context) {
  const f = new Fields(c.req.query())
  const page = Math.max(1, f.integer('page', 1))
  const pageSize = Math.min(100, Math.max(1, f.integer('pageSize', 10)))
  const search = f.string('search')
  const sortBy = f.string('sortBy')?.toLowerCase() ?? ''
  const descending = f.string('sortDir')?.toLowerCase() === 'desc'
  return { f, page, pageSize, search: clean(search), sortBy, descending }
}

const GUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

export const isGuid = (v: string | undefined | null): v is string => !!v && GUID.test(v)

/** Tham số :id trên route phải là UUID; sai định dạng thì trả 404. */
export function routeId(c: Context): string {
  const id = c.req.param('id')
  if (!isGuid(id)) throw new AppError(404, 'Không tìm thấy tài nguyên.')
  return id.toLowerCase()
}
