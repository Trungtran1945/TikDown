# Component specs — bản clone

Đo từ bản gốc ở mức hệ thống (role/vai trò), không lấy logo/icon/copy của bản gốc.
Icon dùng Lucide (MIT). Màu/xanh qua Tailwind emerald/slate tương ứng tokens.json.

## Button
- variants: primary (gradient emerald-500→600, chữ trắng đậm), ghost (viền slate,
  nền trắng), danger-text (chữ đỏ, hover nền đỏ nhạt), toggle kỳ hạn (segmented).
- sizes: sm (pill/badge), md (40px, dùng khắp form), lg (48px hero/CTA).
- states: default, hover (đậm hơn + scale nhẹ ở CTA tải), focus-visible (viền
  emerald + ring), disabled (mờ 60%, cursor not-allowed), loading (spinner nhỏ,
  nhãn giữ cho screen reader).
- dùng ở: S01 tải xuống, S02/S03 submit, S04 đồng bộ/thêm kênh, S08 nâng cấp.

## Input / Select / Textarea
- bo 12px, viền 2px slate-200, focus viền emerald-500 + ring emerald-100;
  icon trái (link/khóa/tìm kiếm) pointer-events-none; nhãn chữ đậm 14px luôn hiện.
- mật khẩu có nút mắt ẩn/hiện; lỗi hiển thị bằng toast + thông báo inline role=alert.
- dùng ở: S01 ô dán link, S02/S03/S09 form, S06 tìm kiếm + lọc kênh, S10 chat.

## Card
- nền trắng (dark: slate-800), bo 16–24px, shadow card; mỗi thẻ canal/video/gói
  có hover nâng nhẹ. Trạng thái trống: viền đứt nét + hướng dẫn hành động tiếp.
- dùng ở: S04 kênh, S06 video, S08 gói + dung lượng, đánh giá S01.

## Badge / nhãn trạng thái
- pill 12px đậm: live=đỏ, ended=xám, pending/awaiting=amber, confirmed=emerald,
  rejected=đỏ nhạt. Nền tảng (Douyin/TikTok...) dùng pill emerald nhạt.
- dùng ở: S01 preview, S05/S07 live, S08 đơn hàng, S11 admin.

## Modal thanh toán
- overlay đen mờ + blur, thẻ pop-in 250ms (tôn trọng prefers-reduced-motion),
  nút đóng X góc phải, QR VietQR khi đã cấu hình ngân hàng, các dòng STK/số tiền/
  nội dung CK có nút sao chép, hai nút "Tôi đã chuyển khoản" / "Để sau".
- dùng ở: S08.

## Toast
- cố định góc phải trên, tối đa 4.5s, ba loại success/error/info với icon;
  role=status aria-live=polite. Dùng cho mọi thao tác async.
- dùng ở: toàn site.

## Điều hướng + FAB hỗ trợ
- nav dính đầu trang: logo tia sét + tên, 3 mục chính (trang chủ/kênh/nâng cấp),
  nút sáng-tối, cụm đăng nhập/đăng ký hoặc menu người dùng; mobile có menu mở rộng
  kèm aria-expanded. FAB chat nổi góc phải dưới (chỉ khi đã đăng nhập) kèm chấm
  số tin chưa đọc, tự tải lại mỗi 20 giây.
- dùng ở: toàn site.

## Bảng (admin/đơn hàng)
- header xám nhỏ, hàng cách vạch nhạt, cuộn ngang khi hẹp; nút hành động nhỏ
  phải hàng. Dùng ở S08 (đơn của tôi), S11 (người dùng/đơn hàng).
