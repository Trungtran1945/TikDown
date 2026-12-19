# Backend checklist — bản clone

Stack: FastAPI + SQLAlchemy 2.0 (SQLite local) + JWT. Xem `replica/architecture.md`.
Biến môi trường: `backend/.env.example` (copy thành `backend/.env`, không có
giá trị thật nào trong repo).

## Auth
- [x] Đăng ký (validate username 3–32 ký tự `[A-Za-z0-9_.-]`, mật khẩu ≥6, email tùy chọn nhưng duy nhất)
- [x] Đăng nhập bằng username hoặc email, cookie HttpOnly SameSite=Lax (+ Bearer cho client/API)
- [x] Đăng xuất xóa cookie; hồ sơ sửa được, đổi mật khẩu kiểm tra mật khẩu cũ
- [x] Phân quyền: user thường chỉ thấy dữ liệu của mình (kiểm thử có ở `tests/test_api.py`); admin qua role
- [x] Khóa tài khoản từ trang quản trị; token hết hạn sau `TOKEN_EXPIRE_DAYS` (mặc định 7 ngày)
- [x] Đặt lại mật khẩu chạy trọn ở local: cấp mã 6 số (hiện ngay khi
      `EXPOSE_RESET_CODE=true`), nhập mã + mật khẩu mới đổi xong đăng nhập ngay;
      lên production đặt `false` và gửi mã qua email/SMS của hệ thống

## Database
- [x] Tạo bảng tự động lần đầu chạy (`init_db`), seed 4 gói + admin + demo
- [x] Ràng buộc: username duy nhất (không phân biệt hoa thường), kênh duy nhất theo user+URL,
      video duy nhất theo user+URL gốc, nội dung chuyển khoản duy nhất
- [x] Tiền VND lưu số nguyên đồng; thời gian UTC trong DB, hiển thị múi giờ trình duyệt
- [x] Sao lưu: copy file `backend/data/app.db` là đủ (SQLite); muốn làm lại từ đầu thì xóa file rồi chạy lại

## Thanh toán (chuyển khoản ngân hàng, không thẻ)
- [x] Tạo đơn gói/dung lượng với nội dung CK duy nhất `TIKDOUxxxxxx`, tính tiền theo kỳ hạn 1/3/12 tháng
- [x] QR VietQR tự sinh khi có `BANK_CODE` + `BANK_ACCOUNT_NO` của chính chủ hệ thống
- [x] Xác nhận chuyển khoản: tự kích hoạt khi `AUTO_APPROVE_PAYMENTS=true` (mặc định local),
      hoặc chờ admin duyệt khi đặt `false` — đều idempotent theo trạng thái đơn (xác nhận 2 lần bị từ chối)
- [x] Gói hết hạn tự rơi về Miễn phí khi đọc subscription; gói cũ bị thay thế (superseded) khi nâng cấp
- [ ] Không tích hợp cổng thanh toán thật (Stripe/…) — bản gốc cũng dùng chuyển khoản + QR

## Tải video & đồng bộ
- [x] Parse đa nền tảng bằng yt-dlp (TikTok/Douyin/YouTube/Facebook/Instagram/X/Xiaohongshu)
- [x] Proxy tải file giữ tên tiếng Việt (Content-Disposition UTF-8), gộp hình+tiếng cho DASH bằng ffmpeg
- [x] Đồng bộ kênh: thủ công + job nền mỗi `SYNC_INTERVAL_MINUTES` phút, lỗi từng kênh không dừng job
- [x] `YTDLP_COOKIES_FILE` tùy chọn cho link cần đăng nhập (cookies của chính người vận hành)

## Bảo mật
- [x] Mật khẩu băm PBKDF2-HMAC-SHA256 200.000 vòng + salt ngẫu nhiên (chỉ dùng thư viện chuẩn)
- [x] `SECRET_KEY` qua biến môi trường — **bắt buộc đổi** khi triển khai thật
- [x] Kiểm tra đầu vào Pydantic mọi route thay đổi dữ liệu; hạn mức số kênh theo
      gói chỉ áp dụng khi `LOCAL_UNLIMITED=false` (mặc định local mở khóa toàn bộ)
- [x] Không ghi mật khẩu/token vào log; `.env` nằm trong `.gitignore`
- [ ] Chưa có rate-limit riêng (chạy sau reverse proxy như Nginx/Caddy khi lên thật thì bật ở đó)

## Jobs & vận hành
- [x] Job đồng bộ kênh trong tiến trình backend (asyncio), tắt bằng `SYNC_INTERVAL_MINUTES=0`
- [x] Ghi live trong sản phẩm: `POST /api/lives/record` + `/stop` + tải file
      (ffmpeg, reconnect, nhật ký `storage/lives/live-<id>.log`, dừng đẹp bằng
      tín hiệu `q`); nhận cả link trang live (YouTube/TikTok... được phân giải
      bằng yt-dlp) lẫn luồng trực tiếp; `backend/record_live.py` để gắn lịch
      tự động khi lên thật
- [x] Health check `GET /api/health` (kèm phiên bản yt-dlp)
