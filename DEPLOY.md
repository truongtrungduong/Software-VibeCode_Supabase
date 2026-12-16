# Triển khai: Database + API lên Supabase, Front-end lên Vercel

```
┌───────────────────────┐   HTTPS + JWT   ┌──────────────────────────────────────┐   SQL   ┌──────────────────────┐
│ Front-end (Vercel)    │ ──────────────▶ │ Supabase Edge Function "api" (Deno)  │ ──────▶ │ Supabase PostgreSQL  │
│ React build tĩnh      │ ◀────────────── │ /functions/v1/api/auth|users|customers│ ◀────── │ users, customers     │
└───────────────────────┘      JSON       └──────────────────────────────────────┘         └──────────────────────┘
```

API là một Edge Function TypeScript trong `supabase/functions/api/`. Front-end biết địa chỉ API qua biến
`VITE_API_BASE_URL`.

| Thành phần | Thư mục | Nơi triển khai |
|---|---|---|
| Lược đồ DB + tài khoản admin | `supabase/migrations/` | Supabase Database (`supabase db push`) |
| Dữ liệu test (tùy chọn) | `database/02_test_data.sql` | Supabase Database (`--include-seed`) |
| Back-end API | `supabase/functions/api/` | Supabase Edge Functions |
| Front-end | `frontend/` | Vercel |

Cả ba phần nằm chung **một repository**: Vercel chỉ build thư mục `frontend/`, Supabase chỉ đọc thư mục `supabase/`.

- **Thiết lập project mới:** làm lần lượt Bước 1 đến Bước 6.
- **Project đã chạy, chỉ cần tự động deploy khi push:** làm phần "Chuẩn bị" rồi tới thẳng Bước 6.

## Chuẩn bị
- Tài khoản [Supabase](https://supabase.com), [Vercel](https://vercel.com) và [GitHub](https://github.com).
- Mã nguồn đã đẩy lên GitHub. Tạo một repository **private**, trống (không chọn thêm README, .gitignore), rồi chạy
  từ thư mục gốc:
  ```powershell
  git remote add origin https://github.com/<tài-khoản>/<tên-repo>.git
  git push -u origin main
  ```
- Node.js 20+. Supabase CLI chạy qua `npx supabase ...`, không cần cài đặt.

## Bước 1 – Tạo project Supabase
1. Supabase Dashboard → **New project**. Ghi lại **database password** và **project ref** (chuỗi trong URL
   `https://<project-ref>.supabase.co`).
2. Từ thư mục gốc của repo:
   ```powershell
   npx supabase login
   npx supabase link --project-ref <project-ref>
   ```

## Bước 2 – Tạo database
```powershell
npx supabase db push                  # chỉ tạo bảng + tài khoản admin / Admin@123
npx supabase db push --include-seed   # hoặc: thêm 5 người dùng + 50 khách hàng + 15 cơ hội test
```
Migration tạo sequence `customer_code_seq`, bảng `users`, `customers`, các index, bật RLS và
thu hồi quyền của role `anon`/`authenticated`. Nhờ vậy không ai đọc được bảng (kể cả `password_hash`) qua REST API
tự sinh của Supabase; dữ liệu chỉ đi qua Edge Function.

Cách khác: dán nội dung file migration rồi `database/02_test_data.sql` vào **SQL Editor** của Supabase và chạy.

> Tài khoản test có mật khẩu công khai (`Admin@123`, `Test@123`). Trên môi trường thật, hãy đăng nhập và
> đổi mật khẩu `admin` ngay, và không nạp dữ liệu test.

## Bước 3 – Khai báo bí mật cho API
```powershell
copy supabase\functions\.env.example supabase\functions\.env
# sửa supabase\functions\.env: JWT_KEY (≥ 32 ký tự, tạo mới) và CORS_ORIGINS
npx supabase secrets set --env-file supabase/functions/.env
```

| Biến | Ý nghĩa |
|---|---|
| `JWT_KEY` | Khóa ký JWT, tối thiểu 32 ký tự. Tạo ngẫu nhiên, không dùng chung với môi trường khác |
| `JWT_ISSUER`, `JWT_AUDIENCE`, `JWT_EXPIRES_MINUTES` | Mặc định `CustomerMgmt`, `CustomerMgmt.Client`, `480` |
| `CORS_ORIGINS` | Origin của front-end, cách nhau bởi dấu phẩy, hỗ trợ `*`. Ví dụ `https://customer-mgmt.vercel.app,https://customer-mgmt-*.vercel.app` |
| `DATABASE_URL` | Tùy chọn. Mặc định dùng `SUPABASE_DB_URL` do Supabase tự cấp |

Bạn chưa có domain Vercel ở bước này? Cứ đặt tạm, rồi sau Bước 5 chạy lại `secrets set`. Secrets có hiệu lực
ngay, không cần deploy lại function.

## Bước 4 – Deploy API
```powershell
npx supabase functions deploy api --no-verify-jwt
```
`--no-verify-jwt` (cũng đã khai báo trong `supabase/config.toml`) là bắt buộc: API tự cấp và tự kiểm tra JWT
của mình, không dùng Supabase Auth.

Kiểm tra:
```powershell
curl https://<project-ref>.supabase.co/functions/v1/api/health          # {"status":"ok"}
```
Đăng nhập thử (PowerShell):
```powershell
Invoke-RestMethod -Method Post -ContentType 'application/json' `
  -Uri https://<project-ref>.supabase.co/functions/v1/api/auth/login `
  -Body '{"username":"admin","password":"Admin@123"}'
```

## Bước 5 – Deploy Front-end lên Vercel
1. Vercel → **Add New → Project** → chọn repository.
2. **Root Directory**: `frontend`. Framework được nhận là **Vite**; lệnh build và thư mục `dist` đã khai báo
   trong `frontend/vercel.json`.
3. **Environment Variables**: thêm
   `VITE_API_BASE_URL = https://<project-ref>.supabase.co/functions/v1/api` (không có dấu `/` ở cuối),
   áp dụng cho Production và Preview.
4. **Deploy**. Ghi lại domain, ví dụ `https://customer-mgmt.vercel.app`.
5. Nếu domain chưa có trong `CORS_ORIGINS`, thêm vào rồi chạy lại `npx supabase secrets set ...` (Bước 3).

`VITE_API_BASE_URL` được gắn vào bản build, nên mỗi lần đổi biến này phải **Redeploy** trên Vercel.
`vercel.json` chuyển mọi đường dẫn về `index.html`, nên tải lại trang `/customers` hay `/users` không bị lỗi 404.

## Bước 6 – Tự động deploy khi push lên GitHub
Sau bước này, mỗi lần push hoặc merge vào `main`, Vercel và Supabase tự cập nhật phần của mình.

### Vercel (front-end)
Nếu project được tạo từ repository ở Bước 5 thì đã có sẵn, bỏ qua phần này. Nếu project được tạo bằng Vercel CLI:
1. Project → **Settings → Git** → kết nối repository.
2. Trong phần cài đặt build của project, đặt **Root Directory** = `frontend`.
3. Kiểm tra `VITE_API_BASE_URL` vẫn có trong **Environment Variables**.

### Supabase (database + API)
1. Project → **Project Settings → Integrations → GitHub Integration** → **Authorize GitHub** → chọn repository.
2. **Working directory**: `.` (thư mục chứa `supabase/`, ở đây là gốc repo).
3. Bật **Deploy to production**, chọn nhánh `main` → **Enable integration**.

| Khi push vào `main` | Có tự động không |
|---|---|
| Migration mới trong `supabase/migrations/` | Có |
| Edge Function khai báo trong `supabase/config.toml` (`api`) | Có |
| Front-end | Có (Vercel) |
| Dữ liệu test `database/02_test_data.sql` | Không |
| Secrets (`JWT_KEY`, `CORS_ORIGINS`) và biến môi trường Vercel | Không, đặt trên Dashboard hoặc bằng CLI |

Tính năng này dùng được trên gói Free của Supabase. Môi trường preview riêng cho từng pull request (branching) cần gói Pro.

### Quy tắc khi làm việc với `main`
- **Migration chạy thẳng vào database thật.** Thử ở máy bằng `database\setup-db.ps1` trước khi push.
- **Không sửa migration đã chạy trên cloud**, hãy tạo file mới: `npx supabase migration new <ten_thay_doi>`.
- **Vercel và Supabase deploy song song**, không có thứ tự cố định. Khi đổi API, thêm trường mới trước và chỉ xóa
  trường cũ ở lần deploy sau, để front-end bản cũ và bản mới đều chạy được.
- **Không commit bí mật.** `.env`, `.env.local` đã nằm trong `.gitignore`; chỉ commit file `.env.example`.

### Deploy thủ công
Vẫn dùng được khi cần:
```powershell
npx supabase db push                                # database
npx supabase functions deploy api --no-verify-jwt   # API
npx vercel deploy --prod                            # front-end
```
Chạy lệnh Vercel ở **thư mục gốc** nếu Root Directory đã là `frontend` (lần đầu CLI sẽ hỏi để liên kết project).
Nếu Root Directory còn để trống thì chạy trong `frontend/`.

## Kiểm tra sau khi triển khai
Mở domain Vercel → đăng nhập `admin / Admin@123` → xem danh sách khách hàng, thêm, sửa, xóa → vào Người dùng.

| Triệu chứng | Nguyên nhân thường gặp |
|---|---|
| "Không kết nối được tới máy chủ API." | Thiếu hoặc sai `VITE_API_BASE_URL`, hoặc domain chưa có trong `CORS_ORIGINS` (xem tab Console của trình duyệt) |
| Mọi request trả 401 ngay cả khi vừa đăng nhập | Deploy function thiếu `--no-verify-jwt` |
| Đăng nhập báo lỗi 500 | Chưa đặt `JWT_KEY` hoặc chưa chạy `db push`. Xem log: Dashboard → Edge Functions → api → Logs |

## Chạy ở máy local
Xem mục "Chạy ở máy local" trong [README.md](README.md).
