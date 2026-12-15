import axios, { AxiosError } from 'axios'
import type { FormInstance } from 'antd'

export const TOKEN_KEY = 'cm_token'

/**
 * Địa chỉ API. Khi chạy local để trống: dùng '/api', Vite proxy sang Edge Function local (xem vite.config.ts).
 * Khi deploy lên Vercel: đặt VITE_API_BASE_URL = https://<project-ref>.supabase.co/functions/v1/api
 */
export const API_BASE_URL = import.meta.env.VITE_API_BASE_URL?.replace(/\/+$/, '') || '/api'

export const api = axios.create({ baseURL: API_BASE_URL })

api.interceptors.request.use((config) => {
  const token = localStorage.getItem(TOKEN_KEY)
  if (token) config.headers.Authorization = `Bearer ${token}`
  return config
})

/** Được AuthProvider gán để tự đăng xuất khi phiên hết hạn (HTTP 401). */
let onUnauthorized: (() => void) | null = null
export const setUnauthorizedHandler = (fn: (() => void) | null) => {
  onUnauthorized = fn
}

api.interceptors.response.use(
  (r) => r,
  (error: AxiosError) => {
    const isLogin = error.config?.url?.includes('/auth/login')
    if (error.response?.status === 401 && !isLogin) onUnauthorized?.()
    return Promise.reject(error)
  },
)

interface ProblemDetails {
  title?: string
  status?: number
  errors?: Record<string, string[]>
}

/** Lấy thông báo lỗi dễ đọc từ phản hồi ProblemDetails của API. */
export function getErrorMessage(err: unknown): string {
  if (axios.isAxiosError<ProblemDetails>(err)) {
    if (!err.response) return 'Không kết nối được tới máy chủ API.'
    const p = err.response.data
    const first = p?.errors ? Object.values(p.errors).flat()[0] : undefined
    return first ?? p?.title ?? `Lỗi ${err.response.status}`
  }
  return 'Đã xảy ra lỗi không xác định.'
}

/** Hiển thị lỗi validate của API ngay dưới từng ô nhập. Trả về true nếu đã gắn được lỗi vào form. */
export function applyFormErrors(form: FormInstance, err: unknown): boolean {
  if (!axios.isAxiosError<ProblemDetails>(err) || !err.response?.data?.errors) return false
  const fields = Object.entries(err.response.data.errors).map(([key, errors]) => {
    const clean = key.replace(/^\$\./, '')
    return { name: clean.charAt(0).toLowerCase() + clean.slice(1), errors }
  })
  form.setFields(fields)
  return fields.length > 0
}
