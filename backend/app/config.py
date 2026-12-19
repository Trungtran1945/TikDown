# -*- coding: utf-8 -*-
"""Cấu hình backend đọc từ biến môi trường (xem .env.example)."""
import os
from pathlib import Path

from dotenv import load_dotenv

BASE_DIR = Path(__file__).resolve().parent.parent  # thư mục backend/
# Đọc backend/.env (không ghi đè biến môi trường đã đặt sẵn, ví dụ khi chạy test).
load_dotenv(BASE_DIR / ".env")
DATA_DIR = BASE_DIR / "data"
STORAGE_DIR = BASE_DIR / "storage"
DATA_DIR.mkdir(parents=True, exist_ok=True)
STORAGE_DIR.mkdir(parents=True, exist_ok=True)


def _bool(name: str, default: bool) -> bool:
    v = os.getenv(name)
    if v is None:
        return default
    return v.strip().lower() in ("1", "true", "yes", "on")


def _int(name: str, default: int) -> int:
    try:
        return int(os.getenv(name, "") or default)
    except ValueError:
        return default


DATABASE_URL = os.getenv("DATABASE_URL", f"sqlite:///{DATA_DIR / 'app.db'}")
SECRET_KEY = os.getenv("SECRET_KEY", "tikdou-clone-dev-secret-doi-trong-production")
TOKEN_EXPIRE_DAYS = _int("TOKEN_EXPIRE_DAYS", 7)

ADMIN_USERNAME = os.getenv("ADMIN_USERNAME", "admin")
ADMIN_PASSWORD = os.getenv("ADMIN_PASSWORD", "Admin@123")
DEMO_USERNAME = os.getenv("DEMO_USERNAME", "demo")
DEMO_PASSWORD = os.getenv("DEMO_PASSWORD", "Demo@123")
SEED_DEMO = _bool("SEED_DEMO", True)

# Ngân hàng nhận chuyển khoản của CHÍNH bạn (để trống = chỉ hiển thị mã đơn, không QR)
BANK_CODE = os.getenv("BANK_CODE", "")          # ví dụ: MB, VCB, BIDV... theo VietQR
BANK_ACCOUNT_NO = os.getenv("BANK_ACCOUNT_NO", "")
BANK_ACCOUNT_NAME = os.getenv("BANK_ACCOUNT_NAME", "")
BANK_NAME = os.getenv("BANK_NAME", "")
AUTO_APPROVE_PAYMENTS = _bool("AUTO_APPROVE_PAYMENTS", True)
ADDON_PRICE_PER_GB_MONTH = _int("ADDON_PRICE_PER_GB_MONTH", 9000)  # VNĐ / GB / tháng

SYNC_INTERVAL_MINUTES = _int("SYNC_INTERVAL_MINUTES", 15)
SYNC_LIMIT = _int("SYNC_LIMIT", 100)  # số video tối đa lấy mỗi lần đồng bộ kênh
YTDLP_COOKIES_FILE = os.getenv("YTDLP_COOKIES_FILE", "")
# Cookie Douyin (JSON do frontend/e2e/harvest-douyin-cookies.mjs thu tu Edge) de tu kiem tra live Douyin.
DOUYIN_COOKIES_FILE = Path(os.getenv("DOUYIN_COOKIES_FILE") or STORAGE_DIR / "douyin-cookies.json")
DOUYIN_AUTO_HARVEST = _bool("DOUYIN_AUTO_HARVEST", True)
FFMPEG_BIN = os.getenv("FFMPEG_BIN", "ffmpeg")

# Chế độ chạy LOCAL: mở khóa toàn bộ — không giới hạn số kênh/dung lượng theo gói,
# hiện mã đặt lại mật khẩu ngay trên giao diện. Đặt LOCAL_UNLIMITED=false khi
# đưa lên production để quay lại cơ chế hạn mức theo gói như bản gốc.
LOCAL_UNLIMITED = _bool("LOCAL_UNLIMITED", True)
EXPOSE_RESET_CODE = _bool("EXPOSE_RESET_CODE", True)

CORS_ORIGINS = [o.strip() for o in os.getenv(
    "CORS_ORIGINS", "http://localhost:5174,http://127.0.0.1:5174").split(",") if o.strip()]
