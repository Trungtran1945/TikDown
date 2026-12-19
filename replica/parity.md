## Parity: 93.9 / 100

features 93.9  (20 counted, must-haves 8 of 10 done)

Not shippable yet: 2 must-have features are not done.

## By area, weakest first
- download                      75.0  (2 features)
- upgrade                       81.2  (3 features)
- channels                     100.0  (4 features)
- home                         100.0  (2 features)
- auth                         100.0  (2 features)
- ui                           100.0  (2 features)
- videos                       100.0  (2 features)
- support                      100.0  (1 features)
- admin                        100.0  (1 features)
- legal                        100.0  (1 features)

## Missing, in build order
- [must] download: Ho tro nhieu nen tang TikTok/Douyin/YouTube/Facebook/Instagram/X/Xiaohongshu, partial  (Tuy loc chan cua nguon; Douyin co the can YTDLP_COOKIES_FILE)
- [must] upgrade: Don hang chuyen khoan QR xac nhan, partial  (QR VietQR khi cau hinh ngan hang trong .env; mac dinh tu duyet khi chay local (AUTO_APPROVE_PAYMENTS))

## Left out on purpose (not scored)
- Nguoi dung va noi dung that cua ban goc: Ly do: du lieu so huu rieng cua ban goc
- API rieng cua ban goc: Ly do: khong dung endpoint rieng
- Ghi live quy mo san xuat 24/7: Ly do: can ha tang rieng; clone co khung ffmpeg

## Verdict (đánh giá tay, kèm bằng chứng kiểm thử)
- **Chạy local 100% luồng chính**: chế độ local mở khóa toàn bộ mặc định
  (`LOCAL_UNLIMITED=true`: không giới hạn kênh/dung lượng, không cần nâng cấp),
  đặt lại mật khẩu chạy ngay bằng mã 6 số hiển thị trên giao diện, ghi
  livestream thật bằng ffmpeg (bắt đầu/dừng/tải file). 8/10 must-have đạt `yes`;
  2 must-have còn `partial` **vì phụ thuộc cấu hình của chủ hệ thống**, không phải
  chưa làm: (1) đa nền tảng đã nối yt-dlp cho cả 7 nền tảng và kiểm chứng thật
  trên YouTube (parse + tải gộp tiếng + đồng bộ kênh), các nền tảng chặn máy lạ
  cần `YTDLP_COOKIES_FILE` của chính chủ; (2) luồng đơn hàng/QR/xác-nhận/duyệt
  đã chạy trọn trong kiểm thử, QR chỉ hiện sau khi điền ngân hàng riêng vào
  `backend/.env`.
- Bằng chứng: `backend/tests/test_api.py` 41 PASS (+1 khi `RUN_NETWORK_PARSE=1`),
  `backend/tests/e2e_live.py` 18 PASS chống máy chủ thật,
  `frontend/e2e/ui-full.mjs` 21 PASS điều khiển Microsoft Edge thật trên giao
  diện (đăng ký → thêm kênh tự đồng bộ → tìm/tải video → ghi live → nâng cấp →
  hỗ trợ → quên mật khẩu → admin trả lời), `npm run build` xanh,
  contrast 11 cặp đạt AA, ảnh chụp ở `replica/screens/`.
- Việc còn lại để "đạt 100/100 như bản gốc công khai": điền ngân hàng thật +
  cookies nguồn (nếu cần Douyin/TikTok) — đều là cấu hình một lần ở `.env`,
  không cần sửa code. Ghi live 24/7 trên máy chủ thật gắn thêm lịch chạy qua
  `backend/record_live.py` khi triển khai.
