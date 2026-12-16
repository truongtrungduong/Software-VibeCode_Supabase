-- =====================================================================
-- Cơ hội kinh doanh (opportunities) gắn với khách hàng.
--   * Mã CH000001 lấy từ sequence opportunity_code_seq.
--   * owner_id: người phụ trách; thành NULL khi tài khoản bị xóa.
--   * closed_at: thời điểm chuyển sang Won/Lost; NULL khi cơ hội còn mở.
-- Chạy lại an toàn (idempotent).
-- =====================================================================

CREATE SEQUENCE IF NOT EXISTS opportunity_code_seq START WITH 1 INCREMENT BY 1 NO CYCLE;

CREATE TABLE IF NOT EXISTS opportunities (
    id uuid NOT NULL,
    opportunity_code character varying(20) NOT NULL,
    name character varying(200) NOT NULL,
    customer_id uuid NOT NULL,
    owner_id uuid,
    stage character varying(20) NOT NULL,
    value numeric(15, 0) NOT NULL,
    probability smallint NOT NULL,
    expected_close_date date NOT NULL,
    closed_at timestamp with time zone,
    lost_reason character varying(500),
    notes character varying(1000),
    created_at timestamp with time zone NOT NULL,
    created_by character varying(50),
    updated_at timestamp with time zone NOT NULL,
    updated_by character varying(50),
    is_deleted boolean NOT NULL,
    CONSTRAINT pk_opportunities PRIMARY KEY (id),
    CONSTRAINT fk_opportunities_customer FOREIGN KEY (customer_id) REFERENCES customers (id),
    CONSTRAINT fk_opportunities_owner FOREIGN KEY (owner_id) REFERENCES users (id) ON DELETE SET NULL,
    CONSTRAINT ck_opportunities_stage CHECK (stage IN ('New', 'Qualified', 'Proposal', 'Negotiation', 'Won', 'Lost')),
    CONSTRAINT ck_opportunities_value CHECK (value >= 0),
    CONSTRAINT ck_opportunities_probability CHECK (probability BETWEEN 0 AND 100)
);

CREATE UNIQUE INDEX IF NOT EXISTS ix_opportunities_code ON opportunities (opportunity_code);
CREATE INDEX IF NOT EXISTS ix_opportunities_customer ON opportunities (customer_id);
CREATE INDEX IF NOT EXISTS ix_opportunities_owner ON opportunities (owner_id);
CREATE INDEX IF NOT EXISTS ix_opportunities_stage ON opportunities (stage);

-- Chặn truy cập trực tiếp qua REST API của Supabase; dữ liệu chỉ đi qua Edge Function "api".
ALTER TABLE opportunities ENABLE ROW LEVEL SECURITY;

DO $$
BEGIN
    IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon') THEN
        REVOKE ALL ON TABLE opportunities FROM anon, authenticated;
        REVOKE ALL ON SEQUENCE opportunity_code_seq FROM anon, authenticated;
    END IF;
END $$;
