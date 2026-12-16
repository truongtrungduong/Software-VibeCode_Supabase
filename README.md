# Customer Management – Quản lý khách hàng

Ứng dụng web gồm **đăng nhập**, **quản lý người sử dụng**, **quản lý khách hàng** và **quản lý cơ hội kinh doanh**.

```
┌──────────────────────────┐   HTTPS/JSON + JWT   ┌───────────────────────────────┐    SQL    ┌────────────────────┐
│ Front-end (Vercel)       │ ───────────────────▶ │ API: Supabase Edge Function   │ ────────▶ │ Supabase PostgreSQL│
│ React + Ant Design       │                      │ "api" (Deno + Hono)           │           │ users, customers   │
└──────────────────────────┘                      └───────────────────────────────┘           └────────────────────┘
```

| Lớp | Công nghệ | Thư mục |
|---|---|---|
| Front-end | React 19, TypeScript, Vite, Ant Design 6, React Router, Axios | `frontend/` |
| API | Supabase Edge Function: Deno, Hono, postgres.js, jose (JWT), bcryptjs | `supabase/functions/api/` |
| Database | PostgreSQL (Supabase), migration SQL | `supabase/migrations/`, dữ liệu test ở `database/` |

Bản đang chạy: **https://customer-mgmt-beta.vercel.app**. Hướng dẫn triển khai: [DEPLOY.md](DEPLOY.md).

## Chạy ở máy local
Yêu cầu: Node.js 20+. API có thể chạy theo một trong hai cách.

**Cách A – Supabase CLI** (cần Docker Desktop; tự tạo Postgres, migration và dữ liệu test)
```powershell
copy supabase\functions\.env.example supabase\functions\.env   # điền JWT_KEY, để CORS_ORIGINS có http://localhost:6201
npx supabase start
npx supabase functions serve api --env-file supabase/functions/.env
```

**Cách B – Deno với PostgreSQL có sẵn** (không cần Docker; cài Deno bằng `npm install -g deno`)
```powershell
database\setup-db.ps1          # tạo DB customer_mgmt ở localhost:5432, áp migration, nạp dữ liệu test
# trong supabase\functions\.env: đặt JWT_KEY và DATABASE_URL=postgres://postgres:postgres@localhost:5432/customer_mgmt
cd supabase\functions\api
deno task dev                  # API ở http://localhost:8000/api
```
Với cách B, tạo `frontend/.env.local` có dòng `API_PROXY_TARGET=http://localhost:8000/api`.

**Front-end** (port 6201; Vite chuyển tiếp `/api` sang API local)
```powershell
cd frontend
npm install      # lần đầu
npm run dev
```
Mở **http://localhost:6201**.

## Tài khoản
| Username | Mật khẩu | Vai trò |
|---|---|---|
| admin | Admin@123 | Admin (luôn có, do migration tạo) |
| quanly01 | Test@123 | Admin (dữ liệu test) |
| nhanvien01, nhanvien02 | Test@123 | Staff (dữ liệu test) |
| nhanvien03 | Test@123 | Staff bị khóa (dữ liệu test) |

## Phân quyền
| Chức năng | Admin | Staff |
|---|---|---|
| Đăng nhập, đổi mật khẩu | ✔ | ✔ |
| Quản lý khách hàng (xem, thêm, sửa, xóa) | ✔ | ✔ |
| Quản lý cơ hội kinh doanh (xem, thêm, sửa, xóa) | ✔ | ✔ |
| Quản lý người dùng (thêm, sửa, khóa/mở, đặt lại mật khẩu, xóa) | ✔ | ✘ (menu bị ẩn, API trả 403) |

Quy tắc bảo vệ: không thể tự xóa, tự khóa hoặc tự đổi vai trò của mình; hệ thống luôn giữ ít nhất 1 Admin
đang hoạt động; tài khoản bị khóa hoặc bị đổi vai trò sẽ mất hiệu lực token ngay lập tức.

## API
Địa chỉ gốc: `https://<project-ref>.supabase.co/functions/v1/api` (cloud) hoặc `/api` qua Vite (local).

| Nhóm | Endpoint |
|---|---|
| Hệ thống | `GET /health` |
| Auth | `POST /auth/login`, `GET /auth/me`, `POST /auth/change-password` |
| Users (Admin) | `GET/POST /users`, `GET/PUT/DELETE /users/{id}`, `PATCH /users/{id}/status`, `POST /users/{id}/reset-password` |
| Customers | `GET/POST /customers`, `GET/PUT/DELETE /customers/{id}` |
| Opportunities | `GET/POST /opportunities`, `GET/PUT/DELETE /opportunities/{id}`, `GET /opportunities/summary`, `GET /opportunities/owners` |

Đăng nhập để lấy `accessToken`, rồi gửi header `Authorization: Bearer <accessToken>` trong các request khác.
Danh sách hỗ trợ `page`, `pageSize` (≤100), `search`, `sortBy`, `sortDir` và các bộ lọc (`customerType`, `status`,
`province` / `role`, `isActive` / `stage`, `customerId`, `ownerId`). Lỗi trả về theo chuẩn ProblemDetails: 400 dữ liệu sai, 401 chưa đăng nhập,
403 không đủ quyền, 404 không tìm thấy, 409 trùng dữ liệu.

## Dữ liệu khách hàng
Mã KH tự sinh (`KH000001`), loại (Cá nhân / Doanh nghiệp), họ tên hoặc tên công ty, mã số thuế (bắt buộc và duy nhất
với doanh nghiệp), CCCD, giới tính, ngày sinh, điện thoại, email, địa chỉ, phường/xã, tỉnh/thành (34 đơn vị hành chính
từ 01/7/2025), người liên hệ, nguồn khách hàng, trạng thái (Đang giao dịch / Tiềm năng / Ngừng giao dịch), ghi chú,
thông tin người tạo/sửa. Xóa khách hàng là xóa mềm (`is_deleted`).

## Dữ liệu cơ hội kinh doanh
Mã cơ hội tự sinh (`CH000001`), tên, khách hàng, người phụ trách, giai đoạn, giá trị dự kiến (VND), xác suất thành công,
ngày dự kiến chốt, lý do thất bại, ghi chú, thông tin người tạo/sửa. Xóa cơ hội là xóa mềm.

| Giai đoạn | Giá trị API | Xác suất mặc định |
|---|---|---|
| Mới | `New` | 10% |
| Đã xác định nhu cầu | `Qualified` | 25% |
| Đã gửi báo giá | `Proposal` | 50% |
| Đang đàm phán | `Negotiation` | 75% |
| Thành công | `Won` | luôn 100% |
| Thất bại | `Lost` | luôn 0%, bắt buộc nhập lý do |

- Doanh thu dự báo = tổng (giá trị × xác suất) của các cơ hội đang mở.
- Thời điểm đóng được ghi khi chuyển sang Thành công/Thất bại và bị xóa khi mở lại cơ hội.
- Không xóa được khách hàng còn cơ hội đang mở (API trả 409).

## Thay đổi cấu trúc database
1. Thêm file `supabase/migrations/<yyyyMMddHHmmss>_<ten>.sql` (viết để chạy lại an toàn: `IF NOT EXISTS`, `IF EXISTS`...).
2. Áp vào DB local: `database\setup-db.ps1` (hoặc `npx supabase db reset` nếu dùng Supabase CLI).
3. Áp lên cloud: `npx supabase db push`.
