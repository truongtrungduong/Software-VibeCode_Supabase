# Database – PostgreSQL local và dữ liệu test

Lược đồ (bảng, index, RLS, tài khoản admin) nằm ở `supabase/migrations/`, dùng chung cho Supabase và máy local.
Thư mục này chứa công cụ tạo DB local và dữ liệu test.

| File | Nội dung | Chạy khi kết nối vào DB |
|---|---|---|
| `00_reset.sql` | **Xóa** và tạo lại database `customer_mgmt` | `postgres` |
| `02_test_data.sql` | 5 người dùng + 50 khách hàng + 15 cơ hội kinh doanh mẫu. Chạy lại an toàn (bỏ qua bản ghi đã có) | `customer_mgmt` |
| `setup-db.ps1` | Tạo DB, áp mọi file trong `supabase/migrations/`, nạp dữ liệu test | – |

DB local mặc định: `localhost:5432`, database `customer_mgmt`, tài khoản `postgres / postgres`.

## Cách chạy

### PowerShell (khuyến nghị)
```powershell
cd database
.\setup-db.ps1            # áp migration + nạp dữ liệu test, giữ dữ liệu hiện có
.\setup-db.ps1 -Reset     # xóa sạch, tạo lại từ đầu
.\setup-db.ps1 -SchemaOnly
```
Nếu PowerShell chặn chạy script: `powershell -ExecutionPolicy Bypass -File .\setup-db.ps1`

### pgAdmin hoặc psql
Chạy lần lượt trên `customer_mgmt`: từng file trong `supabase/migrations/` theo thứ tự tên, rồi `02_test_data.sql`.

### Supabase
`npx supabase db push --include-seed` áp migration và nạp `02_test_data.sql` lên project đã link (xem [DEPLOY.md](../DEPLOY.md)).

## Dữ liệu test

**Người dùng**

| Username | Mật khẩu | Vai trò | Trạng thái |
|---|---|---|---|
| admin | Admin@123 | Admin | Hoạt động |
| quanly01 | Test@123 | Admin | Hoạt động |
| nhanvien01 | Test@123 | Staff | Hoạt động |
| nhanvien02 | Test@123 | Staff | Hoạt động |
| nhanvien03 | Test@123 | Staff | **Bị khóa** (dùng để test đăng nhập bị từ chối) |

**Khách hàng**: 50 bản ghi giả lập: 30 cá nhân, 20 doanh nghiệp (2 mã số thuế chi nhánh dạng `xxxxxxxxxx-001`),
đủ 3 trạng thái (Đang giao dịch / Tiềm năng / Ngừng giao dịch), 18 tỉnh/thành, một số khách không có email.
Mã khách hàng (`KHxxxxxx`) lấy từ sequence `customer_code_seq`, giống như khi thêm qua ứng dụng.

**Cơ hội kinh doanh**: 15 bản ghi giả lập, đủ 6 giai đoạn, mã `CHxxxxxx` lấy từ `opportunity_code_seq`.

## Mô hình dữ liệu

```mermaid
erDiagram
    users {
        uuid id PK
        varchar username UK "chữ thường, 3–50 ký tự"
        varchar password_hash "BCrypt"
        varchar full_name
        varchar email UK
        varchar phone
        varchar role "Admin | Staff"
        boolean is_active
        timestamptz last_login_at
        timestamptz created_at
        timestamptz updated_at
    }
    customers {
        uuid id PK
        varchar customer_code UK "KH000001 (sequence)"
        varchar customer_type "Individual | Business"
        varchar full_name "tên cá nhân / tên công ty"
        varchar tax_code UK "bắt buộc với Business; unique khi chưa xóa"
        varchar id_number "CCCD 12 số"
        varchar gender "Male | Female | Other"
        date date_of_birth
        varchar email
        varchar phone
        varchar address
        varchar ward "phường/xã"
        varchar province "tỉnh/thành (34 đơn vị)"
        varchar contact_person "người liên hệ (Business)"
        varchar source "Website | Referral | Event | Other"
        varchar status "Active | Potential | Inactive"
        varchar notes
        timestamptz created_at
        varchar created_by "username"
        timestamptz updated_at
        varchar updated_by "username"
        boolean is_deleted "xóa mềm"
    }
    opportunities {
        uuid id PK
        varchar opportunity_code UK "CH000001 (sequence)"
        varchar name
        uuid customer_id FK
        uuid owner_id FK "người phụ trách; NULL khi user bị xóa"
        varchar stage "New | Qualified | Proposal | Negotiation | Won | Lost"
        numeric value "VND"
        smallint probability "0–100"
        date expected_close_date
        timestamptz closed_at "khi Won/Lost"
        varchar lost_reason "bắt buộc khi Lost"
        varchar notes
        timestamptz created_at
        varchar created_by "username"
        timestamptz updated_at
        varchar updated_by "username"
        boolean is_deleted "xóa mềm"
    }
    customers ||--o{ opportunities : "có"
    users |o--o{ opportunities : "phụ trách"
```
