/** Lỗi nghiệp vụ, được chuyển thành phản hồi ProblemDetails với mã HTTP tương ứng. */
export class AppError extends Error {
  constructor(
    readonly status: number,
    message: string,
    readonly errors?: Record<string, string[]>,
  ) {
    super(message)
  }
}

export const notFound = (message: string) => new AppError(404, message)
export const conflict = (message: string) => new AppError(409, message)
export const unauthorized = (message: string) => new AppError(401, message)
export const forbidden = (message: string) => new AppError(403, message)

/** Lỗi dữ liệu đầu vào theo từng trường (HTTP 400). Khóa là tên thuộc tính dạng PascalCase. */
export const validationError = (errors: Record<string, string[]>) =>
  new AppError(400, 'Dữ liệu không hợp lệ.', errors)
export const fieldError = (field: string, message: string) => validationError({ [field]: [message] })

const TYPES: Record<number, string> = {
  400: 'https://tools.ietf.org/html/rfc9110#section-15.5.1',
  401: 'https://tools.ietf.org/html/rfc9110#section-15.5.2',
  403: 'https://tools.ietf.org/html/rfc9110#section-15.5.4',
  404: 'https://tools.ietf.org/html/rfc9110#section-15.5.5',
  409: 'https://tools.ietf.org/html/rfc9110#section-15.5.10',
  500: 'https://tools.ietf.org/html/rfc9110#section-15.6.1',
}

/** Phản hồi lỗi dạng ProblemDetails (RFC 7807): { type, title, status, errors? }. */
export function problem(status: number, title: string, errors?: Record<string, string[]>): Response {
  const body = { type: TYPES[status], title, status, ...(errors ? { errors } : {}) }
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/problem+json; charset=utf-8' },
  })
}

export function toProblem(err: unknown): Response {
  if (err instanceof AppError) return problem(err.status, err.message, err.errors)
  if ((err as { code?: string } | null)?.code === '23505') {
    return problem(409, 'Dữ liệu bị trùng với bản ghi đã có.')
  }
  console.error('Unhandled exception', err)
  return problem(500, 'Đã xảy ra lỗi hệ thống. Vui lòng thử lại sau.')
}
