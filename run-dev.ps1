# Chạy kiểu phát triển: backend cổng 8001 (mở cửa sổ riêng) + frontend dev cổng 5174.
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

Start-Process powershell -ArgumentList "-NoExit", "-Command", "Set-Location '$root\backend'; .\.venv\Scripts\python.exe -m uvicorn app.main:app --host 127.0.0.1 --port 8001 --reload"
Write-Host "Backend đang khởi động ở cửa sổ mới (cổng 8001)."
Write-Host "Khởi động frontend dev tại http://127.0.0.1:5174  (Ctrl+C để dừng)"
Push-Location "$root\frontend"
npm run dev
Pop-Location
