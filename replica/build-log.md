# Build log

| ID | Màn hình | Ngày | Trạng thái | Ghi chú |
|----|----------|------|-----------|---------|
| S01 | Trang chủ + tải nhanh | 18/12/2026 | done | Parse bằng yt-dlp; video DASH (YouTube) tải qua endpoint gộp tiếng ffmpeg sau khi kiểm thử thật phát hiện bản tải thẳng bị thiếu tiếng |
| S02 | Đăng nhập | 18/12/2026 | done | Cookie HttpOnly + Bearer; quên mật khẩu báo rõ chưa cấu hình email ở bản local |
| S03 | Đăng ký | 18/12/2026 | done | Validate username/mật khẩu/đồng ý điều khoản |
| S04 | Quản lý kênh | 18/12/2026 | done | Giới hạn số kênh theo gói ở backend; đồng bộ chống trùng theo URL |
| S05 | Chi tiết kênh | 18/12/2026 | done | Tabs video/live, công tắc tự động, thêm bản ghi live thủ công |
| S06 | Thư viện video | 18/12/2026 | done | Tìm kiếm, lọc kênh, phân trang, tải lại qua phân giải mới |
| S07 | Thư viện livestream | 18/12/2026 | done | Lọc trạng thái, xóa bản ghi |
| S08 | Nâng cấp | 18/12/2026 | done | 4 gói x 3 kỳ hạn, mua thêm GB, QR VietQR khi đã cấu hình ngân hàng riêng; đơn chờ hiển thị lại để thanh toán |
| S09 | Hồ sơ | 18/12/2026 | done | Sửa thông tin, đổi mật khẩu, tiến trình kênh/dung lượng |
| S10 | Hỗ trợ | 18/12/2026 | done | Chat 2 chiều, FAB + badge chưa đọc, tự tải lại 12s |
| S11 | Admin | 18/12/2026 | done | Tổng quan, khóa/mở + vai trò người dùng, duyệt/từ chối đơn, hộp thư hỗ trợ |
| S12 | Pháp lý | 18/12/2026 | done | Terms/Privacy/Disclaimer/Copyright viết mới, hỗ trợ cả đuôi .html |

## Khó hơn dự kiến
- Smart App Control trên máy chạy chặn DLL C-extension của SQLAlchemy 2.1
  (lỗi `DLL load failed while importing _util_cy`) → đã ghim `sqlalchemy>=2.0,<2.1`
  trong `backend/requirements.txt` (bản 2.0 chạy phần thuần Python được).
- YouTube trả video dạng DASH tách hình/tiếng: tải thẳng một luồng cho file
  không tiếng → đã thêm `GET /api/download/merged` dùng yt-dlp + ffmpeg gộp
  MP4 truyền thẳng, frontend tự chọn endpoint theo `kind` của định dạng.
- Kiểm thử tải thử qua proxy từng dính giới hạn 256KB ở luồng cũ; sau khi gộp
  tiếng, e2e live đạt (xem `replica/parity.md` và `backend/tests/`).
- Douyin/TikTok dễ bị nền tảng chặn máy chủ lạ: thông báo lỗi tiếng Việt có
  hướng dẫn `YTDLP_COOKIES_FILE`; đồng bộ kênh lỗi không làm hỏng kênh đã tạo.

## Vòng mở khóa local + kiểm thử toàn luồng trên trình duyệt (18/12/2026)
- Thêm `LOCAL_UNLIMITED` (mặc định bật): bỏ chặn số kênh theo gói, mọi tài khoản
  dùng không giới hạn kênh/dung lượng ở bản local; trang kênh/hồ sơ/nâng cấp hiện
  nhãn mở khóa. Đặt `false` để quay lại hạn mức như bản gốc khi lên production.
- Đặt lại mật khẩu chạy trọn ở local: cấp mã 6 số hiện ngay trên giao diện
  (`EXPOSE_RESET_CODE`), đổi mật khẩu bằng mã, kiểm thử API + UI đều đạt.
- Ghi livestream thật trong sản phẩm: `POST /api/lives/record` +
  `/stop` + tải file, ffmpeg thêm reconnect, nhật ký lỗi theo buổi ghi ở
  `storage/lives/live-<id>.log`; dừng ghi bằng tín hiệu `q` để file MP4 hoàn tất
  (cắt tiến trình từng làm mất file khi ghi ngắn).
- Tải gộp tiếng đổi cách làm: yt-dlp tải xuống file tạm rồi ffmpeg gộp (truyền
  thẳng ra stdout bị Google/YouTube trả 403), trả file kèm tự xóa thư mục tạm.
- Thêm `frontend/e2e/ui-full.mjs` (playwright-core + Microsoft Edge thật):
  21 PASS phủ đăng ký → thêm kênh tự đồng bộ → tìm kiếm video → ghi live →
  nâng cấp → hỗ trợ → hồ sơ → quên mật khẩu → admin duyệt đơn/trả lời.
  Ảnh chụp lưu ở `replica/screens/clone-*.png`.

## Sửa lỗi "Không tải/gộp được video" khi dán link YouTube (18/12/2026)
- Người dùng báo lỗi: `{"detail":"Không tải/gộp được video từ liên kết này. Chi
  tiết: [download] 3.4% of 569.23MiB at 5.81MiB/s ETA 01:34"}`.
- Nguyên nhân: máy chủ googlevideo trả 403 ngắt quãng giữa lúc tải theo từng lượt
  trích xuất (tái hiện được ở 2160p với 2 video khác nhau), và thông báo lỗi lấy
  nhầm dòng tiến trình phần trăm thay vì dòng lỗi thật.
- Cách sửa (chỉ backend, ít code nhất): `/api/download/merged` thử lại bằng lượt
  trích xuất mới (yt-dlp `--retries`), lần cuối dự phòng codec avc; chỉ khi tất cả
  thất bại mới trả lỗi, và trích dòng `ERROR` thật thay vì dòng tiến trình.
- Ghi live: tăng `-rw_timeout` lên 20s và chờ ffmpeg 20s khi dừng (luồng chậm
  từng bị cắt trước khi file kịp hoàn tất).
- Kiểm chứng: tải qua giao diện Edge thật đúng video người dùng báo lỗi
  (`oyKcRkxAaLk`): file 622.758.680 bytes về đủ (script
  `frontend/e2e/download-check.mjs`, `npm run test:download`); API 41 PASS;
  e2e live 18 PASS.

## Sửa nút "Bắt đầu ghi live" để nhận link trang live (18/12/2026)
- Người dùng báo bản ghi "Test ghi live" của kênh Chip Gaming bị Lỗi. Nguyên
  nhân: ô nhập nhận link trang YouTube (`watch?v=...`) nhưng ffmpeg không đọc
  được trang web (log: `Invalid data found when processing input`).
- Sửa: `downloader.resolve_stream()` phân giải link trang thành luồng media
  thật bằng yt-dlp (giữ nguyên nếu đã là luồng trực tiếp); `/api/lives/record`
  gọi hàm này trước khi chạy ffmpeg, giữ link trang gốc cho "Mở link gốc" và tự
  điền tiêu đề buổi live nếu ô tiêu đề trống. Gợi ý ô nhập trên giao diện cập nhật.
- Kiểm chứng thật trên kênh Chip Gaming (demo): link live `rMAjitR64XA` được
  phân giải, ghi 15 giây -> file `live-8.mp4` 10.462.230 bytes, tải về được.
- Hồi quy: API 41 PASS, e2e live 20 PASS (sửa script chọn định dạng nhỏ thay vì
  2160p để không quá thời gian chờ), giao diện Edge 21 PASS.
