<#
.SYNOPSIS
  Tạo database customer_mgmt ở PostgreSQL local (áp supabase/migrations) và nạp dữ liệu test bằng psql.

.EXAMPLE
  .\setup-db.ps1            # Tạo bảng (nếu chưa có) + nạp dữ liệu test, giữ dữ liệu hiện có
  .\setup-db.ps1 -Reset     # XÓA database, tạo lại từ đầu rồi nạp dữ liệu test
  .\setup-db.ps1 -SchemaOnly
#>
param(
    [switch]$Reset,
    [switch]$SchemaOnly,
    [string]$PgHost = 'localhost',
    [int]$Port = 5432,
    [string]$User = 'postgres',
    [string]$Password = 'postgres',
    [string]$Psql = 'C:\Program Files\PostgreSQL\18\bin\psql.exe'
)
$ErrorActionPreference = 'Stop'
if (-not (Test-Path $Psql)) {
    $cmd = Get-Command psql -ErrorAction SilentlyContinue
    if ($cmd) { $Psql = $cmd.Source } else { throw "Không tìm thấy psql.exe. Dùng tham số -Psql để chỉ đường dẫn." }
}
$env:PGPASSWORD = $Password
$env:PGCLIENTENCODING = 'UTF8'
$dir = $PSScriptRoot

function Invoke-Psql([string]$Database, [string[]]$Arguments) {
    & $Psql -h $PgHost -p $Port -U $User -d $Database -v ON_ERROR_STOP=1 -q @Arguments
    if ($LASTEXITCODE -ne 0) { throw "psql lỗi (exit code $LASTEXITCODE)" }
}

if ($Reset) {
    Write-Host '>> Xóa và tạo lại database customer_mgmt' -ForegroundColor Yellow
    Invoke-Psql 'postgres' @('-f', "$dir\00_reset.sql")
} else {
    $exists = & $Psql -h $PgHost -p $Port -U $User -d postgres -tAc "SELECT 1 FROM pg_database WHERE datname = 'customer_mgmt'"
    if ($exists -ne '1') {
        Write-Host '>> Tạo database customer_mgmt' -ForegroundColor Yellow
        Invoke-Psql 'postgres' @('-c', "CREATE DATABASE customer_mgmt WITH ENCODING 'UTF8' TEMPLATE template0")
    }
}

# Lược đồ dùng chung với Supabase: áp lần lượt các file trong supabase/migrations (đều chạy lại an toàn).
$migrations = Get-ChildItem (Join-Path $dir '..\supabase\migrations') -Filter '*.sql' | Sort-Object Name
foreach ($m in $migrations) {
    Write-Host ">> Áp migration $($m.Name)" -ForegroundColor Yellow
    Invoke-Psql 'customer_mgmt' @('-f', $m.FullName)
}

if (-not $SchemaOnly) {
    Write-Host '>> Nạp dữ liệu test (02_test_data.sql)' -ForegroundColor Yellow
    Invoke-Psql 'customer_mgmt' @('-f', "$dir\02_test_data.sql")
}
Write-Host 'Hoàn tất.' -ForegroundColor Green
