# TikDou Clone

Bản clone chạy được 100% cục bộ của website **tikdou.site** (dịch vụ tự động
sao lưu video & livestream kênh TikTok/Douyin, tải lẻ video bằng link), dựng
sạch từ đầu theo bộ skill replica (recon → kiến trúc → thiết kế → dựng →
backend → kiểm thử → đối chiếu). Hai thư mục riêng:

```
frontend/   Vite + React + TypeScript + Tailwind CSS (cổng 5174 khi dev)
backend/    Python FastAPI + SQLAlchemy + SQLite + yt-dlp (cổng 8001)
replica/    recon.md, features.csv, architecture.md, design/, build-log.md,
            backend.md, parity.md — hồ sơ đối chiếu với bản gốc
```

## Chạy nhanh (một cổng 8001 — khuyến nghị)

```powershell
# 1) Cài backend (lần đầu)
cd D:\E\Dowload_douyin\backend
python -m venv .venv
.\.venv\Scripts\python.exe -m pip install -r requirements.txt

# 2) Cài + build frontend (lần đầu, và mỗi khi sửa frontend)
cd ..\frontend
npm install
npm run build

# 3) Chạy backend (nó tự phục vụ frontend đã build + API + tự tạo DB)
cd ..\backend
.\.venv\Scripts\python.exe -m uvicorn app.main:app --host 127.0.0.1 --port 8001
```

Rồi mở **http://127.0.0.1:8001**. Hoặc chạy script `run-prod.ps1` ở thư mục gốc.

## Chạy bằng Docker

```powershell
docker compose up -d --build
```

Mở **http://127.0.0.1:8001**. Image gồm frontend đã build + backend FastAPI + ffmpeg; dữ liệu (DB SQLite, file đã ghi/cắt) nằm ở `backend/data` và `backend/storage` trên máy host qua bind mount trong `docker-compose.yml`. Đặt `SECRET_KEY` thật (biến môi trường khi chạy compose) trước khi dùng lâu dài — mật khẩu mặc định `admin/Admin@123` và `demo/Demo@123` chỉ dành cho chạy thử local.

## Chạy kiểu dev (hai cổng, sửa code nóng)

```powershell
# Terminal 1 — backend
cd D:\E\Dowload_douyin\backend; .\.venv\Scripts\python.exe -m uvicorn app.main:app --host 127.0.0.1 --port 8001 --reload
# Terminal 2 — frontend
cd D:\E\Dowload_douyin\frontend; npm run dev
```

Mở **http://127.0.0.1:5174** (Vite tự chuyển `/api` sang backend 8001).
Hoặc dùng script `run-dev.ps1` ở thư mục gốc.

## Tài khoản có sẵn (tạo tự động lần chạy đầu)

| Tài khoản | Mật khẩu | Vai trò |
|---|---|---|
| `demo` | `Demo@123` | Người dùng mẫu: 1 kênh + video/live mẫu |
| `admin` | `Admin@123` | Quản trị: duyệt đơn, khóa/mở người dùng, trả lời hỗ trợ |

Đổi mật khẩu admin ngay khi triển khai thật (trang Hồ sơ, hoặc biến
`ADMIN_PASSWORD` + xóa DB cũ). Đặt `SECRET_KEY` dài và bí mật trong
`backend/.env` (copy từ `.env.example`).

## Chức năng đã làm

- **Trang chủ**: hero, thẻ YYLive/XHSLive, ô dán link tải nhanh (xem trước
  thumbnail/tiêu đề/tác giả/thời lượng, chọn tải video từng chất lượng hoặc
  audio), tính năng, 3 bước, FAQ, đánh giá, footer đầy đủ.
- **Chế độ local mở khóa toàn bộ (mặc định bật)**: không giới hạn số kênh và
  dung lượng theo gói, không cần nâng cấp để dùng mọi tính năng
  (`LOCAL_UNLIMITED=true` trong `backend/.env`; đặt `false` khi lên production
  để quay lại hạn mức theo gói). Bảng giá vẫn hiển thị như bản gốc để đối chiếu
  và bạn vẫn tạo được đơn thử nếu muốn trải nghiệm luồng thanh toán.
- **Tài khoản**: đăng ký/đăng nhập/đăng xuất, hồ sơ, đổi mật khẩu, **quên mật
  khẩu đặt lại được ngay tại local** (cấp mã 6 số hiển thị trên giao diện, hiệu
  lực 15 phút), dark mode lưu lựa chọn.
- **Quản lý kênh**: thêm kênh theo URL (TikTok/Douyin/YouTube/Facebook/
  Instagram/X/Xiaohongshu) — thêm xong **tự đồng bộ ngay** lần đầu, bật/tắt tự
  động video & live, nút **đồng bộ ngay** bất kỳ lúc nào (lấy danh sách mới
  nhất về thư viện, chống trùng), job nền đồng bộ mỗi 15 phút
  (`SYNC_INTERVAL_MINUTES`, tối đa `SYNC_LIMIT` video/lần).
- **Thư viện video/livestream**: tìm kiếm, lọc theo kênh/trạng thái, phân trang,
  tải lại về máy (tự phân giải lại link gốc; video DASH tách hình/tiếng như
  YouTube được tải xuống rồi **gộp tiếng bằng ffmpeg** trước khi trả file), xóa.
  Riêng livestream có thêm **Ghi live ngay**: dán link trang live
  (YouTube/TikTok/Douyin...) hoặc link luồng trực tiếp (.m3u8/.flv/RTMP) — link trang
  được phân giải bằng yt-dlp thành luồng thật trước khi ghi. Khi gắn với một
  kênh đã thêm, có thể để trống link: hệ thống tự kiểm tra kênh YouTube/TikTok/Douyin
  có đang live hay không, ghi ngay nếu có và báo rõ khi chưa live/không kiểm tra được
  (Douyin cần cookie do `cd frontend; node e2e/harvest-douyin-cookies.mjs` thu từ Edge,
  lưu ở `backend/storage/douyin-cookies.json` — file này nằm trong thư mục bị git bỏ qua;
  backend tự thu lại khi thiếu trên máy dev);
  backend ghi file
  MP4 bằng ffmpeg về `backend/storage/lives/`, bấm **Dừng ghi** để hoàn tất
  file rồi tải về máy bằng nút **Tải file đã ghi**.
- **Nâng cấp**: 4 gói giống bản gốc (Miễn phí 0đ/1 kênh/10GB, Khởi đầu
  109K/5/50GB, Tập tành 199K/10/100GB, Làm quen 339K/20/200GB), kỳ hạn
  tháng/quý×3/năm×12, mua thêm dung lượng (10–200GB), đơn hàng chuyển khoản
  với nội dung CK duy nhất + **QR VietQR** khi bạn điền thông tin ngân hàng
  của chính bạn vào `backend/.env` (`BANK_CODE`, `BANK_ACCOUNT_NO`,
  `BANK_ACCOUNT_NAME`, `BANK_NAME`). Mặc định `AUTO_APPROVE_PAYMENTS=true`
  để chạy demo mượt; đặt `false` để admin duyệt thủ công ở trang Quản trị.
- **Hỗ trợ & Admin**: chat hai chiều user↔admin có badge chưa đọc (nút nổi
  trên mọi trang), trang quản trị tổng quan/người dùng/đơn hàng/hộp thư hỗ trợ.
- **Pháp lý**: Điều khoản, Bảo mật, Miễn trừ, Bản quyền (viết mới).

## Kiểm thử (đã chạy thật)

```powershell
cd backend
.\.venv\Scripts\python.exe -m tests.test_api                    # 41 PASS: auth, mở khóa local, đặt lại mật khẩu, ghi live, đơn hàng, hỗ trợ, admin (DB tạm)
$env:RUN_NETWORK_PARSE="1"; .\.venv\Scripts\python.exe -m tests.test_api   # +1 PASS: phân giải video thật
.\.venv\Scripts\python.exe tests\e2e_live.py                    # 18 PASS chống máy chủ thật: tải gộp tiếng, ghi live thật, đồng bộ kênh thật
cd ..\frontend; npm run test:ui                                  # 21 PASS điều khiển Microsoft Edge thật: đăng ký -> thêm kênh tự đồng bộ -> tải -> ghi live -> nâng cấp -> hỗ trợ -> quên mật khẩu -> admin
```

Frontend: `npm run build` phải xanh (TypeScript + Vite). Đã kiểm chứng toàn bộ
luồng người dùng bằng Microsoft Edge thật (playwright-core qua `npm run test:ui`,
ảnh chụp các màn hình ở `replica/screens/`) ở cả cổng 5174 (dev) lẫn 8001.

## Lưu ý quan trọng

- **Phụ thuộc máy chủ nguồn**: TikTok/Douyin có thể chặn/tốn cookie. Nếu một
  link bị nền tảng yêu cầu đăng nhập, hãy xuất file cookies của **chính bạn**
  từ trình duyệt (tiện ích Get cookies.txt) rồi đặt
  `YTDLP_COOKIES_FILE=/đường/dẫn/cookies.txt` trong `backend/.env`.
- **Ghi livestream**: dùng nút **Ghi live ngay** trên trang Thư viện
  livestream (dán link luồng trực tiếp) là ghi thật bằng ffmpeg; đồng bộ kênh
  cũng tự ghi nhận buổi đang phát. Muốn ghi 24/7 không cần bấm tay khi lên
  máy chủ thật thì gắn thêm lịch chạy qua `backend/record_live.py`. Nhật ký
  lỗi từng buổi ghi nằm ở `backend/storage/lives/live-<id>.log`.
- **Bản quyền**: chỉ sao lưu nội dung của chính bạn hoặc nội dung bạn được
  phép lưu trữ; người dùng tự chịu trách nhiệm pháp lý. Đây là bản dựng cho
  mục đích học tập/vận hành cá nhân của bạn — khi phát hành thương mại, hãy
  đổi tên thương hiệu/màu nhận diện riêng (xem `replica/design/`) và dùng tài
  khoản ngân hàng của chính bạn.
- **SMTP/Email**: chưa gửi email thật. Ở chế độ local, đặt lại mật khẩu chạy
  trọn vẹn bằng mã 6 số hiển thị ngay trên giao diện
  (`EXPOSE_RESET_CODE=true`); khi lên production đặt `false` và gắn dịch vụ
  gửi mail/SMS của riêng bạn vào endpoint forgot-password.
- **Xóa dữ liệu làm lại**: dừng server rồi xóa `backend/data/app.db`, chạy lại
  sẽ tự tạo DB + tài khoản mẫu mới.
- Cần `ffmpeg` trong PATH để tải bản gộp tiếng (YouTube DASH). Máy đã có thì
  bỏ qua.
