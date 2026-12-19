# Chạy bản production một cổng 8001: build frontend rồi khởi động backend.
$ErrorActionPreference = "Stop"
$root = $PSScriptRoot

if (-not (Test-Path "$root\backend\.venv\Scripts\python.exe")) {
  Write-Host "Chưa cài backend. Đang tạo .venv và cài đặt..."
  Push-Location "$root\backend"
  python -m venv .venv
  .\.venv\Scripts\python.exe -m pip install -r requirements.txt
  Pop-Location
}
if (-not (Test-Path "$root\frontend\node_modules")) {
  Write-Host "Chưa cài frontend. Đang chạy npm install..."
  Push-Location "$root\frontend"
  npm install
  Pop-Location
}

Write-Host "Đang build frontend..."
Push-Location "$root\frontend"
npm run build
Pop-Location

Write-Host "Khởi động backend tại http://127.0.0.1:8001  (Ctrl+C để dừng)"
Push-Location "$root\backend"
.\.venv\Scripts\python.exe -m uvicorn app.main:app --host 127.0.0.1 --port 8001
Pop-Location
