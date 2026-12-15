/// <reference types="vite/client" />

interface ImportMetaEnv {
  /** Địa chỉ Back-end API, ví dụ https://<project-ref>.supabase.co/functions/v1/api. Để trống: '/api'. */
  readonly VITE_API_BASE_URL?: string
}

interface ImportMeta {
  readonly env: ImportMetaEnv
}
