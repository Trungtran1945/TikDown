# Architecture — bản clone TikDou

## Stack
| Lớp | Chọn | Lý do |
|-----|------|-------|
| Frontend | Vite + React + TypeScript + Tailwind CSS v4 + react-router-dom + lucide-react | Nhanh, đúng hệ sinh thái web hiện đại, build tĩnh |
| Backend | Python FastAPI + SQLAlchemy 2 + SQLite (file local) | Chạy 100% trên máy cá nhân không cần cài DB server; yt-dlp là thư viện Python |
| Tải video | yt-dlp (backend) | Hỗ trợ TikTok/YouTube/Facebook/Instagram/X... bằng công cụ công khai |
| Auth | JWT (PyJWT), cookie HttpOnly + Bearer cho client/API | Đơn giản, không cần dịch vụ ngoài |
| Jobs | Vòng lặp nền trong tiến trình backend (đồng bộ kênh định kỳ) | Không thêm hạ tầng |

Một database SQLite, không microservice. Frontend cổng 5174, backend 8001,
Vite proxy `/api` -> backend khi phát triển. Khi chạy production: build frontend
rồi phục vụ bằng `backend` (thư mục `frontend/dist` được mount tĩnh nếu có) hoặc
mọi static server.

## Schema (SQLite, xem backend/app/models.py)
users, plans, subscriptions, storage_addons, payment_orders, channels, videos,
lives, support_messages. Mọi bảng sở hữu có `user_id` + khóa ngoại rõ ràng;
thời gian lưu UTC dạng ISO qua SQLAlchemy DateTime(timezone=True); tiền VND là
số nguyên đồng. `plans.slug` unique; `channels` unique (user_id,url);
`videos` unique (user_id,source_url).

## API chính
- `GET /api/health`
- `POST /api/auth/register|login`, `GET /api/auth/me`, `PATCH /api/auth/me`,
  `POST /api/auth/change-password`, `POST /api/auth/logout`
- `POST /api/download/parse` (khách được dùng), `GET /api/download/stream` (proxy tải)
- `GET/POST /api/plans`, `GET /api/my/subscription`, `GET/POST /api/orders`,
  `POST /api/orders/{id}/confirm`, `GET /api/my/orders`
- `GET/POST/PATCH/DELETE /api/channels`, `POST /api/channels/{id}/sync`
- `GET /api/videos`, `GET /api/videos/{id}`, `DELETE /api/videos/{id}`,
  `POST /api/videos/{id}/download-info`
- `GET/DELETE /api/lives`, `POST /api/lives` (tạo bản ghi live thủ công)
- `GET/POST /api/support/messages`, `GET /api/support/unread`, `POST /api/support/read`
- Admin: `GET /api/admin/stats|users|orders|support/inbox`,
  `PATCH /api/admin/users/{id}`, `POST /api/admin/orders/{id}/approve|reject`

## Phần dễ cắn
- Douyin/TikTok chặn máy chủ lạ: parse có thể lỗi -> thông báo tiếng Việt rõ,
  gợi ý cấu hình `YTDLP_COOKIES_FILE` (file cookies của chính người dùng).
- URL định dạng tải hết hạn nhanh: frontend tải qua proxy ngay sau khi parse;
  thư viện luôn parse lại trước khi tải.
- Xung đột đồng bộ: upsert theo source_url; job nền bọc try/except từng kênh.
- Hạn mức: kiểm tra số kênh theo gói đang hiệu lực ở tầng service; dung lượng
  dùng = tổng filesize đã ghi nhận + mốc addon.

## Thứ tự dựng
1. Khung app + auth + plans (lát dọc). 2. Tải nhanh (F01). 3. Kênh + đồng bộ +
thư viện. 4. Đơn hàng/gói. 5. Hỗ trợ + admin. 6. Pháp lý + hoàn thiện UI.
