-- =====================================================================
-- XÓA và TẠO LẠI database customer_mgmt (mất toàn bộ dữ liệu!)
-- Chạy khi đang kết nối tới database "postgres" (không phải customer_mgmt).
-- =====================================================================
DROP DATABASE IF EXISTS customer_mgmt WITH (FORCE);
CREATE DATABASE customer_mgmt
    WITH ENCODING = 'UTF8'
         TEMPLATE = template0;
