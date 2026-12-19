# Recon — TikDou (tikdou.site)

Ngày khảo sát: 18/12/2026. Nguồn: trang công khai (trang chủ, đăng nhập, đăng ký,
nâng cấp, robots.txt, sitemap.xml) ở tốc độ đọc tay. Không đọc bundle JS, không
gọi API riêng của bản gốc.

## Phạm vi clone (lát cắt lõi)
Trang chủ + tải nhanh bằng link, tài khoản (đăng ký/đăng nhập/hồ sơ), quản lý
kênh sao lưu tự động, thư viện video, thư viện livestream, nâng cấp gói +
mua thêm dung lượng (mô phỏng chuyển khoản, admin duyệt), hỗ trợ qua chat,
trang admin tối thiểu, các trang pháp lý. Không clone: dữ liệu/người dùng của
bản gốc, hạ tầng ghi live 24/7 quy mô lớn, thanh toán thật của bản gốc.

## Màn hình (Sxx)
| ID | Màn hình | Đường dẫn | Mục đích | Thành phần chính | Trạng thái thấy |
|----|----------|-----------|----------|------------------|----------------|
| S01 | Trang chủ | `/` | Giới thiệu + tải nhanh | Nav, promo YYLive/XHSLive, hero, ô dán link, tính năng, 3 bước, thống kê, FAQ, đánh giá, footer | khách, đã đăng nhập |
| S02 | Đăng nhập | `/login` | Đăng nhập | username, password, ghi nhớ, quên mật khẩu | filled, error (qua form) |
| S03 | Đăng ký | `/register` | Tạo tài khoản | username, họ tên/email/SĐT/địa chỉ tùy chọn, mật khẩu, xác nhận, đồng ý điều khoản | filled |
| S04 | Quản lý kênh | `/channels` | Thêm/kích hoạt sao lưu kênh | danh sách kênh, form thêm (URL/ID), bật tải video/live | khách bị đưa về trang chủ |
| S05 | Chi tiết kênh | trong `/channels` | Video + live của một kênh | avatar, tên, nút đồng bộ, tab video/live, công tắc tự động | suy từ điều hướng |
| S06 | Thư viện video | `/videos` | Video đã sao lưu | lưới/bảng video, tải lại, xóa | route có trong robots |
| S07 | Thư viện live | `/lives` | Buổi live đã ghi | danh sách live, trạng thái, tải | route có trong robots |
| S08 | Nâng cấp | `/upgrade` | Bảng giá + thanh toán | toggle tháng/quý/năm, 4 gói, mua thêm dung lượng, QR chuyển khoản, pending order, FAQ | đầy đủ |
| S09 | Hồ sơ | `/profile` | Tài khoản + gói hiện tại | thông tin cá nhân, gói, dung lượng | route có trong robots |
| S10 | Hỗ trợ | `/support` + FAB | Chat user-admin | bong bóng chat, nút nổi, badge chưa đọc | route có trong robots |
| S11 | Admin | `/admin` | Vận hành | người dùng, đơn hàng, hỗ trợ | route có trong robots (chỉ admin) |
| S12 | Trang pháp lý | `/terms.html` `/privacy-policy.html` `/disclaimer.html` `/copyright` | Điều khoản/bản quyền | văn bản | công khai |

## Luồng người dùng (Fxx)
- F01 Khách tải lẻ: S01 dán link -> xem trước (thumbnail, tiêu đề, tác giả,
  thời lượng) -> chọn tải video/audio -> nhận file qua máy chủ, không lưu bản sao.
- F02 Đăng ký/đăng nhập: S03 -> S04; S02 -> S04/S09. 3 lần nhấp tới kênh.
- F03 Thêm kênh sao lưu: S04 dán URL/ID kênh -> hệ thống lấy danh sách video
  mới nhất -> bật "tự động tải video" / "tự động ghi live" -> đồng bộ nền định kỳ.
- F04 Xem/tải lại: S06/S07 -> tải video đã lưu (phân giải lại link gốc) hoặc xóa.
- F05 Nâng cấp: S08 chọn gói + kỳ hạn -> tạo đơn (nội dung CK) -> quét QR/chuyển
  khoản -> xác nhận -> (admin duyệt ở bản gốc; bản clone tự duyệt khi chạy local) -> gói có hiệu lực.
- F06 Hỗ trợ: bấm FAB/S10 -> gửi tin -> admin trả lời ở S11 -> badge khi có tin mới.

## Gói giá quan sát được (bản gốc, /upgrade)
| Gói | Giá/tháng | Kênh | Lưu trữ |
|-----|-----------|------|---------|
| Miễn phí | 0 | 1 | 10 GB |
| Khởi đầu | 109.000đ | 5 | 50 GB |
| Tập tành | 199.000đ | 10 | 100 GB |
| Làm quen | 339.000đ | 20 | 200 GB |
Kỳ hạn quý = tháng x3, năm = tháng x12 (không giảm giá). Mua thêm dung lượng
cộng vào hạn mức. Thanh toán chuyển khoản ngân hàng + QR VietQR, trạng thái đơn
chờ xác nhận, tạo đơn không thanh toán có thể bị khóa tính năng.

## Mô hình dữ liệu suy ra
- User: username, password_hash, email?, fullname?, phone?, address?, role, is_active.
  Bằng chứng: form S03. Độ tin cậy: cao.
- Plan/Subscription: plan slug, giá tháng, max_channels, storage_gb, kỳ hạn tháng,
  starts_at/ends_at. Bằng chứng: S08. Cao.
- PaymentOrder: user, loại (gói/dung lượng), số tiền, nội dung CK, trạng thái,
  thời điểm tạo/xác nhận. Bằng chứng: S08 modal pending. Cao.
- Channel: user, nền tảng, URL/username, tên hiển thị, avatar, auto_video, auto_live,
  last_synced_at. Bằng chứng: S04/S01. Cao.
- Video: channel?, source_url, title, thumbnail, uploader, duration, filesize, ext.
  Bằng chứng: thẻ preview S01, S06. Cao.
- Live: channel, title, stream_url/file, trạng thái, started/ended. Trung bình.
- SupportMessage: user, sender role, body, read_at. Bằng chứng: FAB + nút admin. Cao.

## Không thể / không clone
- Tài khoản, dữ liệu, file đã lưu và người dùng thật của bản gốc.
- Endpoint/API riêng, cookie Douyin/TikTok của bản gốc.
- Ghi livestream 24/7 quy mô sản xuất (hạ tầng riêng); bản clone có đồng bộ
  định kỳ + khung ghi live bằng ffmpeg để tự triển khai.
- Tiền thật chảy vào tài khoản ngân hàng của bản gốc; clone dùng cấu hình ngân
  hàng riêng qua biến môi trường, mặc định trống.

## Kích cỡ: M-L. Phần cứng nhất: (1) phân giải/tải video đa nền tảng (yt-dlp,
Douyin dễ chặn), (2) đồng bộ kênh + hạn mức gói/dung lượng, (3) luồng đơn
hàng/gói có hạn dùng.
