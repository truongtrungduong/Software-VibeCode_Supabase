-- =====================================================================
-- Lược đồ CSDL Customer Management: sequence mã KH, bảng users, customers và index.
--   * Bật RLS và thu hồi quyền của anon/authenticated: dữ liệu chỉ đi qua Edge Function "api",
--     không ai đọc được bảng users (có password_hash) qua REST API tự sinh của Supabase.
--   * Tài khoản mặc định admin / Admin@123.
-- Chạy lại an toàn (idempotent).
-- =====================================================================

CREATE SEQUENCE IF NOT EXISTS customer_code_seq START WITH 1 INCREMENT BY 1 NO CYCLE;

CREATE TABLE IF NOT EXISTS customers (
    id uuid NOT NULL,
    customer_code character varying(20) NOT NULL,
    customer_type character varying(20) NOT NULL,
    full_name character varying(200) NOT NULL,
    tax_code character varying(20),
    id_number character varying(20),
    gender character varying(10),
    date_of_birth date,
    email character varying(100),
    phone character varying(20) NOT NULL,
    address character varying(255),
    ward character varying(100),
    province character varying(100),
    contact_person character varying(100),
    source character varying(20) NOT NULL,
    status character varying(20) NOT NULL,
    notes character varying(1000),
    created_at timestamp with time zone NOT NULL,
    created_by character varying(50),
    updated_at timestamp with time zone NOT NULL,
    updated_by character varying(50),
    is_deleted boolean NOT NULL,
    CONSTRAINT pk_customers PRIMARY KEY (id)
);

CREATE TABLE IF NOT EXISTS users (
    id uuid NOT NULL,
    username character varying(50) NOT NULL,
    password_hash character varying(100) NOT NULL,
    full_name character varying(100) NOT NULL,
    email character varying(100) NOT NULL,
    phone character varying(20),
    role character varying(20) NOT NULL,
    is_active boolean NOT NULL,
    last_login_at timestamp with time zone,
    created_at timestamp with time zone NOT NULL,
    updated_at timestamp with time zone NOT NULL,
    CONSTRAINT pk_users PRIMARY KEY (id)
);

CREATE UNIQUE INDEX IF NOT EXISTS ix_customers_customer_code ON customers (customer_code);
CREATE INDEX IF NOT EXISTS ix_customers_phone ON customers (phone);
CREATE INDEX IF NOT EXISTS ix_customers_province ON customers (province);
CREATE UNIQUE INDEX IF NOT EXISTS ix_customers_tax_code ON customers (tax_code)
    WHERE tax_code IS NOT NULL AND is_deleted = false;
CREATE UNIQUE INDEX IF NOT EXISTS ix_users_email ON users (email);
CREATE UNIQUE INDEX IF NOT EXISTS ix_users_username ON users (username);

-- Bảo mật: chặn truy cập trực tiếp qua REST API của Supabase (Edge Function kết nối bằng role postgres,
-- là chủ sở hữu bảng nên không bị RLS chặn).
ALTER TABLE users ENABLE ROW LEVEL SECURITY;
ALTER TABLE customers ENABLE ROW LEVEL SECURITY;

DO $$
BEGIN
    -- Role anon/authenticated chỉ có trên Supabase; bỏ qua khi chạy trên PostgreSQL thường.
    IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon') THEN
        REVOKE ALL ON TABLE users, customers FROM anon, authenticated;
        REVOKE ALL ON SEQUENCE customer_code_seq FROM anon, authenticated;
    END IF;
END $$;

-- Tài khoản mặc định admin / Admin@123 (cùng id và hash với database/02_test_data.sql).
INSERT INTO users (id, username, password_hash, full_name, email, phone, role, is_active, last_login_at, created_at, updated_at)
VALUES ('2280c378-eb4a-5d49-9eaa-d8ddffe37408', 'admin',
        '$2b$11$JIN0t5lk9Go/HWmx37T5..XbV4wNKxcH0kL/nYunSS/u4YPGpIvgG',
        'Quản trị hệ thống', 'admin@customermgmt.local', NULL, 'Admin', true, NULL, now(), now())
ON CONFLICT DO NOTHING;
