# -*- coding: utf-8 -*-
"""TikDou clone — FastAPI app.

Chạy:  uvicorn app.main:app --host 127.0.0.1 --port 8001  (từ thư mục backend/)
"""
import asyncio
import json
import logging
import re
import secrets
import shutil
import subprocess
import sys
import tempfile
import time
from contextlib import asynccontextmanager
from datetime import datetime, timedelta, timezone
from pathlib import Path
from urllib.parse import quote, urlparse

import httpx
from fastapi import Depends, FastAPI, HTTPException, Query, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse, JSONResponse, StreamingResponse
from sqlalchemy import func, or_
from sqlalchemy.orm import Session

from . import config
from .db import SessionLocal, get_db, init_db
from .downloader import (
    PLATFORM_NAMES, DownloadError, USER_AGENT, detect_platform,
    extract_channel, find_live_page, parse_video, resolve_stream, username_from_url,
)
from .models import (
    Channel, Live, PaymentOrder, Plan, StorageAddon, Subscription,
    SupportMessage, User, Video, utcnow,
)
from .schemas import (
    AdminUserPatch, ChannelCreate, ChannelUpdate, ChangePasswordIn,
    ForgotPasswordIn, LiveCreate, LiveRecordIn, LiveTrimIn, LoginIn, OrderCreate,
    ParseIn, RegisterIn, ResetPasswordIn, SupportCreate, UpdateMeIn,
)
from .security import create_token, decode_token, hash_password, verify_password

logging.basicConfig(level=logging.INFO, format="%(asctime)s %(levelname)s %(message)s")
log = logging.getLogger("tikdou-clone")

COOKIE = "tikdou_clone_token"
USERNAME_RE = re.compile(r"^[A-Za-z0-9_.\-]{3,32}$")
FRONTEND_DIST = config.BASE_DIR.parent / "frontend" / "dist"

# Tiến trình ffmpeg đang ghi live: live_id -> (Popen, monotonic_start, log_fh)
_RECORDINGS: dict[int, tuple] = {}
# Mã đặt lại mật khẩu ở chế độ local: username_lower -> (code, hết hạn)
_RESET_CODES: dict[str, tuple[str, datetime]] = {}


# --------------------------------------------------------------------------- #
# Phụ trợ
# --------------------------------------------------------------------------- #
def iso(dt):
    if dt is None:
        return None
    if dt.tzinfo is None:
        dt = dt.replace(tzinfo=timezone.utc)
    return dt.astimezone(timezone.utc).isoformat()


def user_out(u: User) -> dict:
    return {
        "id": u.id, "username": u.username, "fullname": u.fullname or "",
        "email": u.email or "", "phone": u.phone or "", "address": u.address or "",
        "role": u.role, "is_active": bool(u.is_active), "created_at": iso(u.created_at),
    }


def plan_out(p: Plan) -> dict:
    try:
        features = json.loads(p.features or "[]")
    except (TypeError, ValueError):
        features = []
    return {
        "id": p.id, "slug": p.slug, "name": p.name, "tagline": p.tagline or "",
        "monthly_price": p.monthly_price, "max_channels": p.max_channels,
        "storage_gb": p.storage_gb, "features": features,
        "sort_order": p.sort_order, "is_popular": bool(p.is_popular),
    }


def get_plan(db: Session, slug: str) -> Plan | None:
    return db.query(Plan).filter(Plan.slug == slug).first()


def active_subscription(db: Session, user: User):
    """Trả về (plan, subscription|None). Không có gói hiệu lực -> gói Miễn phí."""
    now = utcnow()
    subs = (db.query(Subscription)
            .filter(Subscription.user_id == user.id, Subscription.status == "active")
            .order_by(Subscription.id.desc()).all())
    for sub in subs:
        if sub.ends_at is None:
            plan = db.get(Plan, sub.plan_id)
            if plan:
                return plan, sub
        else:
            ends = sub.ends_at if sub.ends_at.tzinfo else sub.ends_at.replace(tzinfo=timezone.utc)
            if ends > now:
                plan = db.get(Plan, sub.plan_id)
                if plan:
                    return plan, sub
    free = get_plan(db, "free")
    return free, None


def addon_gb(db: Session, user: User) -> int:
    now = utcnow()
    total = 0
    for a in db.query(StorageAddon).filter(StorageAddon.user_id == user.id).all():
        if a.ends_at is None:
            total += a.gb
        else:
            ends = a.ends_at if a.ends_at.tzinfo else a.ends_at.replace(tzinfo=timezone.utc)
            if ends > now:
                total += a.gb
    return total


def subscription_info(db: Session, user: User) -> dict:
    plan, sub = active_subscription(db, user)
    used = db.query(func.coalesce(func.sum(Video.filesize), 0)).filter(
        Video.user_id == user.id).scalar() or 0
    ch_count = db.query(func.count(Channel.id)).filter(Channel.user_id == user.id).scalar() or 0
    total_gb = (plan.storage_gb if plan else 10) + addon_gb(db, user)
    return {
        "plan": plan_out(plan) if plan else None,
        "status": sub.status if sub else "free",
        "ends_at": iso(sub.ends_at) if sub else None,
        "months": sub.months if sub else 0,
        "max_channels": plan.max_channels if plan else 1,
        "unlimited": bool(config.LOCAL_UNLIMITED),
        "channels_used": int(ch_count),
        "storage_gb": total_gb,
        "storage_used_bytes": int(used),
        "storage_used_gb": round(int(used) / (1024 ** 3), 3),
    }


def channel_out(db: Session, ch: Channel) -> dict:
    v = db.query(func.count(Video.id)).filter(Video.channel_id == ch.id).scalar() or 0
    lv = db.query(func.count(Live.id)).filter(Live.channel_id == ch.id).scalar() or 0
    return {
        "id": ch.id, "user_id": ch.user_id, "platform": ch.platform,
        "platform_name": PLATFORM_NAMES.get(ch.platform, "Khác"),
        "url": ch.url, "username": ch.username or "",
        "display_name": ch.display_name or ch.username or ch.url,
        "avatar_url": ch.avatar_url or "", "description": ch.description or "",
        "auto_video": bool(ch.auto_video), "auto_live": bool(ch.auto_live),
        "last_synced_at": iso(ch.last_synced_at), "created_at": iso(ch.created_at),
        "video_count": int(v), "live_count": int(lv),
    }


def video_out(v: Video) -> dict:
    return {
        "id": v.id, "user_id": v.user_id, "channel_id": v.channel_id,
        "source_url": v.source_url, "title": v.title or "",
        "thumbnail": v.thumbnail or "", "uploader": v.uploader or "",
        "duration_sec": v.duration_sec or 0, "filesize": v.filesize or 0,
        "ext": v.ext or "", "view_count": v.view_count or 0,
        "published_at": v.published_at or "", "status": v.status,
        "created_at": iso(v.created_at),
    }


def live_out(lv: Live) -> dict:
    has_file = bool(getattr(lv, "file_path", "") and Path(lv.file_path).is_file())
    return {
        "id": lv.id, "user_id": lv.user_id, "channel_id": lv.channel_id,
        "title": lv.title or "", "thumbnail": lv.thumbnail or "",
        "stream_url": lv.stream_url or "", "status": lv.status,
        "duration_sec": lv.duration_sec or 0, "filesize": lv.filesize or 0,
        "started_at": lv.started_at or "", "created_at": iso(lv.created_at),
        "has_file": has_file,
        "is_recording": lv.id in _RECORDINGS,
    }


def bank_block() -> dict:
    return {
        "bank_code": config.BANK_CODE, "bank_name": config.BANK_NAME,
        "account_no": config.BANK_ACCOUNT_NO, "account_name": config.BANK_ACCOUNT_NAME,
    }


def qr_url(order: PaymentOrder) -> str:
    b = bank_block()
    if not (b["bank_code"] and b["account_no"]):
        return ""
    name = quote(b["account_name"] or "", safe="")
    return (f"https://img.vietqr.io/image/{b['bank_code']}-{b['account_no']}-compact2.png"
            f"?amount={order.amount}&addInfo={quote(order.transfer_content, safe='')}"
            f"&accountName={name}")


def order_out(o: PaymentOrder) -> dict:
    return {
        "id": o.id, "user_id": o.user_id, "kind": o.kind,
        "plan_slug": o.plan_slug, "months": o.months, "gb": o.gb,
        "amount": o.amount, "transfer_content": o.transfer_content,
        "status": o.status, "created_at": iso(o.created_at),
        "confirmed_at": iso(o.confirmed_at), "bank": bank_block(), "qr_url": qr_url(o),
    }


def support_out(m: SupportMessage) -> dict:
    return {
        "id": m.id, "user_id": m.user_id, "sender_role": m.sender_role,
        "body": m.body, "created_at": iso(m.created_at),
    }


def _set_auth_cookie(response, user: User):
    token = create_token(user.id, user.role)
    response.set_cookie(
        COOKIE, token, httponly=True, samesite="lax",
        max_age=config.TOKEN_EXPIRE_DAYS * 86400, path="/",
    )
    return token


def _user_from_token(db: Session, token: str | None) -> User | None:
    if not token:
        return None
    payload = decode_token(token)
    if not payload:
        return None
    try:
        user = db.get(User, int(payload.get("sub", "")))
    except (TypeError, ValueError):
        return None
    if not user or not user.is_active:
        return None
    return user


def get_current_user(request: Request, db: Session = Depends(get_db)) -> User:
    token = request.cookies.get(COOKIE)
    if not token:
        auth = request.headers.get("Authorization", "")
        if auth.lower().startswith("bearer "):
            token = auth[7:].strip()
    user = _user_from_token(db, token)
    if not user:
        raise HTTPException(401, "Chưa đăng nhập hoặc phiên đã hết hạn.")
    return user


def get_optional_user(request: Request, db: Session = Depends(get_db)) -> User | None:
    token = request.cookies.get(COOKIE)
    if not token:
        auth = request.headers.get("Authorization", "")
        if auth.lower().startswith("bearer "):
            token = auth[7:].strip()
    return _user_from_token(db, token)


def get_admin(user: User = Depends(get_current_user)) -> User:
    if user.role != "admin":
        raise HTTPException(403, "Chỉ quản trị viên mới xem được trang này.")
    return user


def activate_order(db: Session, order: PaymentOrder) -> None:
    now = utcnow()
    if order.kind == "plan":
        plan = get_plan(db, order.plan_slug)
        if not plan:
            return
        for sub in db.query(Subscription).filter(
                Subscription.user_id == order.user_id,
                Subscription.status == "active").all():
            sub.status = "superseded"
        ends = None if plan.monthly_price == 0 else now + timedelta(days=30 * order.months)
        db.add(Subscription(user_id=order.user_id, plan_id=plan.id,
                            months=order.months, status="active",
                            starts_at=now, ends_at=ends))
    elif order.kind == "addon":
        ends = now + timedelta(days=30 * order.months)
        db.add(StorageAddon(user_id=order.user_id, gb=order.gb,
                            months=order.months, ends_at=ends))
    order.status = "confirmed"
    order.confirmed_at = now


def new_transfer_content(db: Session) -> str:
    for _ in range(20):
        code = "TIKDOU" + secrets.token_hex(3).upper()
        if not db.query(PaymentOrder).filter(
                PaymentOrder.transfer_content == code).first():
            return code
    return "TIKDOU" + secrets.token_hex(6).upper()


# --------------------------------------------------------------------------- #
# Đồng bộ kênh (dùng cho nút Đồng bộ và job nền)
# --------------------------------------------------------------------------- #
def sync_channel_by_id(channel_id: int) -> dict:
    db = SessionLocal()
    try:
        ch = db.get(Channel, channel_id)
        if not ch:
            raise DownloadError("Kênh không còn tồn tại.")
        result = extract_channel(ch.url, limit=max(config.SYNC_LIMIT, 1))
        entries = result["entries"]
        if not entries:
            raise DownloadError(
                "Không lấy được video nào từ kênh này. Kiểm tra lại URL kênh, "
                "hoặc đặt YTDLP_COOKIES_FILE nếu nền tảng yêu cầu đăng nhập.")
        new_videos = new_lives = 0
        for e in entries:
            if e["is_live"] or e["live_status"] == "is_live":
                exists = db.query(Live).filter(
                    Live.user_id == ch.user_id, Live.channel_id == ch.id,
                    Live.stream_url == e["source_url"]).first()
                if not exists:
                    db.add(Live(user_id=ch.user_id, channel_id=ch.id, title=e["title"],
                                thumbnail=e["thumbnail"], stream_url=e["source_url"],
                                status="live" if e["live_status"] == "is_live" else "ended",
                                duration_sec=e["duration"] or 0))
                    new_lives += 1
                continue
            exists = db.query(Video).filter(
                Video.user_id == ch.user_id,
                Video.source_url == e["source_url"]).first()
            if exists:
                if exists.channel_id is None:
                    exists.channel_id = ch.id
                continue
            db.add(Video(user_id=ch.user_id, channel_id=ch.id,
                         source_url=e["source_url"], title=e["title"],
                         thumbnail=e["thumbnail"], uploader=e["uploader"] or ch.display_name,
                         duration_sec=e["duration"] or 0,
                         view_count=e["view_count"] or 0,
                         published_at=str(e["published_at"] or ""), status="synced"))
            new_videos += 1
        if result.get("title"):
            ch.display_name = result["title"]
        if result.get("username"):
            ch.username = result["username"]
        if result.get("avatar"):
            ch.avatar_url = result["avatar"]
        if result.get("description"):
            ch.description = result["description"]
        ch.last_synced_at = utcnow()
        db.commit()
        return {"channel_id": ch.id, "fetched": len(entries),
                "new_videos": new_videos, "new_lives": new_lives}
    finally:
        db.close()


async def _scheduler():
    interval = max(config.SYNC_INTERVAL_MINUTES, 1) * 60
    while True:
        await asyncio.sleep(interval)
        try:
            db = SessionLocal()
            try:
                ids = [c.id for c in db.query(Channel).filter(Channel.auto_video.is_(True)).all()]
            finally:
                db.close()
            for cid in ids:
                try:
                    await asyncio.to_thread(sync_channel_by_id, cid)
                except Exception as exc:  # một kênh lỗi không dừng cả job
                    log.warning("Đồng bộ kênh %s thất bại: %s", cid, exc)
        except Exception as exc:
            log.warning("Job đồng bộ lỗi: %s", exc)


@asynccontextmanager
async def lifespan(_app: FastAPI):
    init_db()
    task = None
    if config.SYNC_INTERVAL_MINUTES > 0:
        task = asyncio.create_task(_scheduler())
    yield
    if task:
        task.cancel()
    for entry in list(_RECORDINGS.values()):
        try:
            if entry[0].poll() is None:
                entry[0].terminate()
        except Exception:
            pass
        if len(entry) > 2:
            try:
                entry[2].close()
            except Exception:
                pass
    _RECORDINGS.clear()


app = FastAPI(title="TikDou Clone API", version="1.0.0", lifespan=lifespan)
app.add_middleware(
    CORSMiddleware,
    allow_origins=config.CORS_ORIGINS,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


# --------------------------------------------------------------------------- #
# Hệ thống / tài khoản
# --------------------------------------------------------------------------- #
@app.get("/api/health")
def health():
    try:
        import yt_dlp
        version = yt_dlp.version.__version__
    except Exception:
        version = "unavailable"
    return {"status": "ok", "app": "TikDou Clone", "yt_dlp": version}


@app.post("/api/auth/register", status_code=201)
def register(payload: RegisterIn, db: Session = Depends(get_db)):
    username = payload.username.strip()
    if not USERNAME_RE.match(username):
        raise HTTPException(400, "Tên đăng nhập chỉ gồm chữ, số và . _ - (3-32 ký tự), không dấu, không khoảng trắng.")
    if len(payload.password) < 6:
        raise HTTPException(400, "Mật khẩu cần ít nhất 6 ký tự.")
    if db.query(User).filter(func.lower(User.username) == username.lower()).first():
        raise HTTPException(400, "Tên đăng nhập đã tồn tại.")
    email = (payload.email or "").strip()
    if email:
        if "@" not in email:
            raise HTTPException(400, "Email chưa đúng định dạng.")
        if db.query(User).filter(func.lower(User.email) == email.lower()).first():
            raise HTTPException(400, "Email đã được dùng cho tài khoản khác.")
    user = User(username=username, password_hash=hash_password(payload.password),
                fullname=payload.fullname.strip(), email=email,
                phone=payload.phone.strip(), address=payload.address.strip())
    db.add(user)
    db.commit()
    db.refresh(user)
    token = create_token(user.id, user.role)
    resp = JSONResponse(status_code=201, content={"user": user_out(user), "token": token})
    resp.set_cookie(COOKIE, token, httponly=True, samesite="lax",
                    max_age=config.TOKEN_EXPIRE_DAYS * 86400, path="/")
    return resp


@app.post("/api/auth/login")
def login(payload: LoginIn, db: Session = Depends(get_db)):
    ident = payload.username.strip().lower()
    user = db.query(User).filter(
        or_(func.lower(User.username) == ident,
            func.lower(User.email) == ident)).first()
    if not user or not verify_password(payload.password, user.password_hash):
        raise HTTPException(401, "Tên đăng nhập hoặc mật khẩu không đúng.")
    if not user.is_active:
        raise HTTPException(403, "Tài khoản đang bị khóa. Vui lòng liên hệ quản trị viên.")
    token = create_token(user.id, user.role)
    resp = JSONResponse(content={"user": user_out(user), "token": token})
    resp.set_cookie(COOKIE, token, httponly=True, samesite="lax",
                    max_age=config.TOKEN_EXPIRE_DAYS * 86400, path="/")
    return resp


@app.post("/api/auth/logout")
def logout():
    resp = JSONResponse(content={"ok": True})
    resp.delete_cookie(COOKIE, path="/")
    return resp


@app.get("/api/auth/me")
def me(db: Session = Depends(get_db), user: User = Depends(get_current_user)):
    data = user_out(user)
    data["subscription"] = subscription_info(db, user)
    return data


@app.patch("/api/auth/me")
def update_me(payload: UpdateMeIn, db: Session = Depends(get_db),
              user: User = Depends(get_current_user)):
    if payload.fullname is not None:
        user.fullname = payload.fullname.strip()
    if payload.phone is not None:
        user.phone = payload.phone.strip()
    if payload.address is not None:
        user.address = payload.address.strip()
    if payload.email is not None:
        email = payload.email.strip()
        if email and "@" not in email:
            raise HTTPException(400, "Email chưa đúng định dạng.")
        clash = db.query(User).filter(
            func.lower(User.email) == email.lower(), User.id != user.id).first()
        if email and clash:
            raise HTTPException(400, "Email đã được dùng cho tài khoản khác.")
        user.email = email
    db.commit()
    db.refresh(user)
    return user_out(user)


@app.post("/api/auth/change-password")
def change_password(payload: ChangePasswordIn, db: Session = Depends(get_db),
                    user: User = Depends(get_current_user)):
    if not verify_password(payload.current_password, user.password_hash):
        raise HTTPException(400, "Mật khẩu hiện tại không đúng.")
    if len(payload.new_password) < 6:
        raise HTTPException(400, "Mật khẩu mới cần ít nhất 6 ký tự.")
    user.password_hash = hash_password(payload.new_password)
    db.commit()
    return {"ok": True}


@app.post("/api/auth/forgot-password")
def forgot_password(payload: ForgotPasswordIn, db: Session = Depends(get_db)):
    """Cấp mã đặt lại mật khẩu. Ở chế độ local (mặc định) mã được hiện ngay trên
    giao diện để dùng luôn; lên thật hãy đặt EXPOSE_RESET_CODE=false và gửi mã
    qua email/SMS của hệ thống."""
    ident = payload.username.strip().lower()
    user = db.query(User).filter(
        or_(func.lower(User.username) == ident,
            func.lower(User.email) == ident)).first()
    dev_code = None
    if user and user.is_active:
        code = f"{secrets.randbelow(1_000_000):06d}"
        _RESET_CODES[user.username.lower()] = (
            code, utcnow() + timedelta(minutes=15))
        if config.EXPOSE_RESET_CODE:
            dev_code = code
    return {
        "ok": True,
        "message": "Nếu tài khoản tồn tại, mã đặt lại mật khẩu đã được cấp (hiệu lực 15 phút).",
        "dev_code": dev_code,
    }


@app.post("/api/auth/reset-password")
def reset_password(payload: ResetPasswordIn, db: Session = Depends(get_db)):
    ident = payload.username.strip().lower()
    if len(payload.new_password) < 6:
        raise HTTPException(400, "Mật khẩu mới cần ít nhất 6 ký tự.")
    entry = _RESET_CODES.get(ident)
    now = utcnow()
    if not entry or entry[1] < now:
        _RESET_CODES.pop(ident, None)
        raise HTTPException(400, "Mã xác nhận đã hết hạn. Hãy yêu cầu cấp mã mới.")
    code, _exp = entry
    user = db.query(User).filter(
        or_(func.lower(User.username) == ident,
            func.lower(User.email) == ident)).first()
    if not user or payload.code.strip() != code:
        raise HTTPException(400, "Mã xác nhận không đúng.")
    user.password_hash = hash_password(payload.new_password)
    _RESET_CODES.pop(ident, None)
    db.commit()
    return {"ok": True, "message": "Đã đặt lại mật khẩu. Hãy đăng nhập bằng mật khẩu mới."}


# --------------------------------------------------------------------------- #
# Tải nhanh (khách cũng dùng được như bản gốc)
# --------------------------------------------------------------------------- #
@app.post("/api/download/parse")
async def download_parse(payload: ParseIn, _user: User | None = Depends(get_optional_user)):
    try:
        return await asyncio.to_thread(parse_video, payload.url)
    except DownloadError as exc:
        raise HTTPException(422, str(exc)) from exc


@app.get("/api/download/stream")
async def download_stream(url: str = Query(...), filename: str = Query("video.mp4")):
    parsed = urlparse(url)
    if parsed.scheme not in ("http", "https") or not parsed.hostname:
        raise HTTPException(400, "URL tải file chưa hợp lệ.")
    host = parsed.hostname.lower()
    referer = "https://www.douyin.com/" if "douyin" in host else \
        "https://www.tiktok.com/" if "tiktok" in host else "https://www.youtube.com/"
    headers = {"User-Agent": USER_AGENT, "Referer": referer}
    client = httpx.AsyncClient(timeout=180, follow_redirects=True, headers=headers)
    req = client.build_request("GET", url)
    resp = await client.send(req, stream=True)
    if resp.status_code != 200:
        code = resp.status_code
        await resp.aclose()
        await client.aclose()
        raise HTTPException(502, f"Máy chủ nguồn trả lỗi {code}. Liên kết tải có thể đã hết hạn — hãy tải lại từ đầu.")
    safe_name = re.sub(r'[\\/:*?"<>|]+', "_", filename or "video.mp4").strip() or "video.mp4"
    out_headers = {
        "Content-Disposition": f"attachment; filename*=UTF-8''{quote(safe_name)}",
    }
    if resp.headers.get("content-length"):
        out_headers["Content-Length"] = resp.headers["content-length"]
    media_type = resp.headers.get("content-type", "application/octet-stream")

    async def gen():
        try:
            async for chunk in resp.aiter_bytes(65536):
                yield chunk
        finally:
            await resp.aclose()
            await client.aclose()

    return StreamingResponse(gen(), media_type=media_type, headers=out_headers)


@app.get("/api/download/merged")
def download_merged(url: str = Query(...), height: int = Query(0, ge=0, le=4320),
                    filename: str = Query("video.mp4")):
    """Tải video dạng DASH (hình và tiếng tách riêng, vd YouTube) về file tạm
    bằng bộ tải của yt-dlp rồi gộp hình+tiếng bằng ffmpeg, sau đó trả file về
    trình duyệt. (Truyền thẳng ra stdout dễ bị máy chủ nguồn trả 403.)"""
    parsed = urlparse(url)
    if parsed.scheme not in ("http", "https") or not parsed.hostname:
        raise HTTPException(400, "URL video chưa hợp lệ.")
    # Máy chủ nguồn (vd googlevideo) hay trả 403 ngắt quãng giữa chừng theo từng
    # lượt trích xuất: thử lại bằng lượt trích xuất mới, rồi dự phòng codec avc.
    if height > 0:
        attempts = [
            (f"bv*[height<={height}]+ba/b[height<={height}]/b", "3"),
            (f"bv*[height<={height}]+ba/b[height<={height}]/b", "3"),
            (f"bv*[height<={height}][vcodec^=avc]+ba/bv*[height<={height}]+ba/b", "8"),
        ]
    else:
        attempts = [("bv*+ba/b", "3"), ("bv*[vcodec^=avc]+ba/bv*+ba/b", "8")]
    tmpdir = tempfile.mkdtemp(prefix="tikdou-merged-")
    out_template = str(Path(tmpdir) / "video.mp4")
    produced = []
    last_stderr = ""
    for fmt, retries in attempts:
        for partial in Path(tmpdir).glob("video.*"):
            partial.unlink(missing_ok=True)
        cmd = [sys.executable, "-m", "yt_dlp", "--no-playlist", "--retries", retries,
               "--format", fmt, "--merge-output-format", "mp4",
               "-o", out_template, url]
        if config.YTDLP_COOKIES_FILE:
            cmd[2:2] = ["--cookies", config.YTDLP_COOKIES_FILE]
        try:
            result = subprocess.run(cmd, capture_output=True, text=True, timeout=1800)
        except subprocess.TimeoutExpired:
            shutil.rmtree(tmpdir, ignore_errors=True)
            raise HTTPException(504, "Tải/gộp video quá lâu (hết thời gian chờ). Hãy thử lại hoặc chọn chất lượng thấp hơn.") from None
        last_stderr = result.stderr or ""
        produced = [p for p in Path(tmpdir).glob("video.*") if p.is_file() and p.stat().st_size > 0]
        if result.returncode == 0 and produced:
            break
        produced = []
    if not produced:
        shutil.rmtree(tmpdir, ignore_errors=True)
        errors = [ln.strip() for ln in last_stderr.splitlines() if "ERROR" in ln]
        if errors:
            detail = errors[-1][:300]
        else:
            lines = [ln.strip() for ln in last_stderr.splitlines()
                     if ln.strip() and "[download]" not in ln]
            detail = lines[-1][:300] if lines else "không rõ nguyên nhân"
        raise HTTPException(502, f"Không tải/gộp được video từ liên kết này. Chi tiết: {detail}")
    chosen = max(produced, key=lambda p: p.stat().st_size)
    media_types = {".mp4": "video/mp4", ".webm": "video/webm", ".mkv": "video/x-matroska"}
    safe_name = re.sub(r'[\\/:*?"<>|]+', "_", filename or "video.mp4").strip() or "video.mp4"
    stem = Path(safe_name).stem or "video"
    download_name = stem + (chosen.suffix or ".mp4")

    def _cleanup():
        shutil.rmtree(tmpdir, ignore_errors=True)

    from starlette.background import BackgroundTask
    return FileResponse(
        chosen, media_type=media_types.get(chosen.suffix.lower(), "application/octet-stream"),
        filename=download_name, background=BackgroundTask(_cleanup))


# --------------------------------------------------------------------------- #
# Gói + đơn hàng
# --------------------------------------------------------------------------- #
@app.get("/api/plans")
def list_plans(db: Session = Depends(get_db)):
    plans = db.query(Plan).order_by(Plan.sort_order).all()
    return {
        "plans": [plan_out(p) for p in plans],
        "addon_price_per_gb_month": config.ADDON_PRICE_PER_GB_MONTH,
        "addon_options_gb": [10, 20, 50, 100, 200],
        "bank": bank_block(),
    }


@app.get("/api/my/subscription")
def my_subscription(db: Session = Depends(get_db), user: User = Depends(get_current_user)):
    return subscription_info(db, user)


@app.post("/api/orders", status_code=201)
def create_order(payload: OrderCreate, db: Session = Depends(get_db),
                 user: User = Depends(get_current_user)):
    if payload.months not in (1, 3, 12):
        raise HTTPException(400, "Kỳ hạn chỉ hỗ trợ 1, 3 hoặc 12 tháng.")
    if payload.kind == "plan":
        plan = get_plan(db, payload.plan_slug)
        if not plan:
            raise HTTPException(400, "Gói không tồn tại.")
        amount = plan.monthly_price * payload.months
        gb = 0
    else:
        gb = payload.gb
        if gb not in (10, 20, 50, 100, 200):
            raise HTTPException(400, "Dung lượng mua thêm phải là 10, 20, 50, 100 hoặc 200 GB.")
        amount = gb * config.ADDON_PRICE_PER_GB_MONTH * payload.months
    order = PaymentOrder(
        user_id=user.id, kind=payload.kind,
        plan_slug=payload.plan_slug if payload.kind == "plan" else "",
        months=payload.months, gb=gb, amount=amount,
        transfer_content=new_transfer_content(db), status="pending",
    )
    db.add(order)
    db.flush()
    if amount == 0:
        activate_order(db, order)
    db.commit()
    db.refresh(order)
    return order_out(order)


@app.get("/api/my/orders")
def my_orders(db: Session = Depends(get_db), user: User = Depends(get_current_user)):
    orders = (db.query(PaymentOrder).filter(PaymentOrder.user_id == user.id)
              .order_by(PaymentOrder.id.desc()).limit(100).all())
    return [order_out(o) for o in orders]


@app.post("/api/orders/{order_id}/confirm")
def confirm_order(order_id: int, db: Session = Depends(get_db),
                  user: User = Depends(get_current_user)):
    order = db.get(PaymentOrder, order_id)
    if not order or order.user_id != user.id:
        raise HTTPException(404, "Không tìm thấy đơn hàng.")
    if order.status != "pending":
        raise HTTPException(400, "Đơn hàng này không còn ở trạng thái chờ thanh toán.")
    if config.AUTO_APPROVE_PAYMENTS:
        activate_order(db, order)
        msg = "Đã xác nhận — gói đã được kích hoạt."
    else:
        order.status = "awaiting_confirm"
        msg = "Đã ghi nhận chuyển khoản, quản trị viên sẽ duyệt trong thời gian sớm nhất."
    db.commit()
    db.refresh(order)
    data = order_out(order)
    data["message"] = msg
    return data


# --------------------------------------------------------------------------- #
# Kênh
# --------------------------------------------------------------------------- #
def _owned_channel(db: Session, user: User, channel_id: int) -> Channel:
    ch = db.get(Channel, channel_id)
    if not ch or (ch.user_id != user.id and user.role != "admin"):
        raise HTTPException(404, "Không tìm thấy kênh.")
    return ch


@app.get("/api/channels")
def list_channels(db: Session = Depends(get_db), user: User = Depends(get_current_user)):
    rows = (db.query(Channel).filter(Channel.user_id == user.id)
            .order_by(Channel.created_at.desc()).all())
    return [channel_out(db, c) for c in rows]


@app.post("/api/channels", status_code=201)
def create_channel(payload: ChannelCreate, db: Session = Depends(get_db),
                   user: User = Depends(get_current_user)):
    url = (payload.url or "").strip()
    if not url.startswith("http"):
        raise HTTPException(400, "URL kênh phải bắt đầu bằng https://")
    if db.query(Channel).filter(Channel.user_id == user.id, Channel.url == url).first():
        raise HTTPException(400, "Bạn đã thêm kênh này rồi.")
    if not config.LOCAL_UNLIMITED:
        info = subscription_info(db, user)
        if info["channels_used"] >= info["max_channels"]:
            raise HTTPException(403, f"Gói hiện tại ({info['plan']['name'] if info['plan'] else 'Miễn phí'}) "
                                    f"tối đa {info['max_channels']} kênh. Hãy nâng cấp gói để thêm kênh.")
    username = username_from_url(url)
    ch = Channel(
        user_id=user.id, platform=detect_platform(url), url=url, username=username,
        display_name=payload.display_name.strip() or (f"@{username}" if username else url),
        auto_video=payload.auto_video, auto_live=payload.auto_live,
    )
    db.add(ch)
    db.commit()
    db.refresh(ch)
    return channel_out(db, ch)


@app.get("/api/channels/{channel_id}")
def get_channel(channel_id: int, db: Session = Depends(get_db),
                user: User = Depends(get_current_user)):
    return channel_out(db, _owned_channel(db, user, channel_id))


@app.patch("/api/channels/{channel_id}")
def update_channel(channel_id: int, payload: ChannelUpdate,
                   db: Session = Depends(get_db),
                   user: User = Depends(get_current_user)):
    ch = _owned_channel(db, user, channel_id)
    if payload.display_name is not None:
        ch.display_name = payload.display_name.strip() or ch.display_name
    if payload.auto_video is not None:
        ch.auto_video = payload.auto_video
    if payload.auto_live is not None:
        ch.auto_live = payload.auto_live
    db.commit()
    db.refresh(ch)
    return channel_out(db, ch)


@app.delete("/api/channels/{channel_id}")
def delete_channel(channel_id: int, db: Session = Depends(get_db),
                   user: User = Depends(get_current_user)):
    ch = _owned_channel(db, user, channel_id)
    db.query(Video).filter(Video.channel_id == ch.id).delete()
    db.query(Live).filter(Live.channel_id == ch.id).delete()
    db.delete(ch)
    db.commit()
    return {"ok": True}


@app.post("/api/channels/{channel_id}/sync")
async def sync_channel(channel_id: int, db: Session = Depends(get_db),
                       user: User = Depends(get_current_user)):
    _owned_channel(db, user, channel_id)
    try:
        result = await asyncio.to_thread(sync_channel_by_id, channel_id)
    except DownloadError as exc:
        raise HTTPException(502, str(exc)) from exc
    ch = db.get(Channel, channel_id)
    result["channel"] = channel_out(db, ch) if ch else None
    return result


# --------------------------------------------------------------------------- #
# Thư viện video / live
# --------------------------------------------------------------------------- #
@app.get("/api/videos")
def list_videos(channel_id: int | None = Query(None), q: str = Query(""),
                page: int = Query(1, ge=1), per_page: int = Query(24, ge=1, le=100),
                db: Session = Depends(get_db),
                user: User = Depends(get_current_user)):
    query = db.query(Video).filter(Video.user_id == user.id)
    if channel_id:
        query = query.filter(Video.channel_id == channel_id)
    if q.strip():
        like = f"%{q.strip()}%"
        query = query.filter(or_(Video.title.ilike(like), Video.uploader.ilike(like)))
    total = query.count()
    rows = (query.order_by(Video.created_at.desc())
            .offset((page - 1) * per_page).limit(per_page).all())
    return {"items": [video_out(v) for v in rows], "total": total,
            "page": page, "per_page": per_page}


def _owned_video(db: Session, user: User, video_id: int) -> Video:
    v = db.get(Video, video_id)
    if not v or (v.user_id != user.id and user.role != "admin"):
        raise HTTPException(404, "Không tìm thấy video.")
    return v


@app.delete("/api/videos/{video_id}")
def delete_video(video_id: int, db: Session = Depends(get_db),
                 user: User = Depends(get_current_user)):
    db.delete(_owned_video(db, user, video_id))
    db.commit()
    return {"ok": True}


@app.post("/api/videos/{video_id}/download-info")
async def video_download_info(video_id: int, db: Session = Depends(get_db),
                              user: User = Depends(get_current_user)):
    v = _owned_video(db, user, video_id)
    try:
        info = await asyncio.to_thread(parse_video, v.source_url)
    except DownloadError as exc:
        raise HTTPException(502, str(exc)) from exc
    info["video_id"] = v.id
    return info


def _owned_live(db: Session, user: User, live_id: int) -> Live:
    live = db.get(Live, live_id)
    if not live or (live.user_id != user.id and user.role != "admin"):
        raise HTTPException(404, "Không tìm thấy bản ghi live.")
    return live


def _finalize_recording(db: Session, live: Live, stop: bool = False) -> None:
    entry = _RECORDINGS.pop(live.id, None)
    proc = entry[0] if entry else None
    started = entry[1] if entry else None
    log_fh = entry[2] if entry and len(entry) > 2 else None
    try:
        proc_running = proc is not None and proc.poll() is None
    except Exception:
        proc_running = False
    if proc_running and stop:
        # Gửi 'q' để ffmpeg tự hoàn tất file MP4 thay vì cắt tiến trình.
        try:
            if proc.stdin:
                proc.stdin.write(b"q")
                proc.stdin.flush()
        except Exception:
            pass
        try:
            proc.wait(timeout=20)
        except subprocess.TimeoutExpired:
            proc.terminate()
            try:
                proc.wait(timeout=5)
            except subprocess.TimeoutExpired:
                proc.kill()
    try:
        if proc is not None and proc.stdin:
            proc.stdin.close()
    except Exception:
        pass
    path = Path(live.file_path or "")
    if path.is_file() and path.stat().st_size > 0:
        live.filesize = int(path.stat().st_size)
        live.status = "ended"
        if started is not None:
            live.duration_sec = max(live.duration_sec or 0,
                                    int(time.monotonic() - started))
    else:
        live.filesize = 0
        live.status = "failed"
    if log_fh is not None:
        try:
            log_fh.close()
        except Exception:
            pass
    db.commit()


def _reap_recordings(db: Session, user: User) -> None:
    """Kết thúc các buổi ghi mà tiến trình ffmpeg đã tự thoát (live kết thúc)."""
    rows = db.query(Live).filter(
        Live.user_id == user.id, Live.status == "recording").all()
    for live in rows:
        entry = _RECORDINGS.get(live.id)
        try:
            dead = entry is None or entry[0].poll() is not None
        except Exception:
            dead = True
        if dead:
            _finalize_recording(db, live, stop=False)


@app.get("/api/lives")
def list_lives(channel_id: int | None = Query(None),
               db: Session = Depends(get_db),
               user: User = Depends(get_current_user)):
    _reap_recordings(db, user)
    query = db.query(Live).filter(Live.user_id == user.id)
    if channel_id:
        query = query.filter(Live.channel_id == channel_id)
    rows = query.order_by(Live.created_at.desc()).limit(200).all()
    return [live_out(x) for x in rows]


@app.post("/api/lives", status_code=201)
def create_live(payload: LiveCreate, db: Session = Depends(get_db),
                user: User = Depends(get_current_user)):
    if payload.channel_id:
        _owned_channel(db, user, payload.channel_id)
    live = Live(user_id=user.id, channel_id=payload.channel_id,
                title=payload.title.strip(), stream_url=payload.stream_url.strip(),
                status=payload.status if payload.status in
                ("scheduled", "live", "recording", "ended", "failed") else "ended")
    db.add(live)
    db.commit()
    db.refresh(live)
    return live_out(live)


@app.post("/api/lives/record", status_code=201)
def record_live(payload: LiveRecordIn, db: Session = Depends(get_db),
                user: User = Depends(get_current_user)):
    """Bắt đầu ghi một buổi live bằng ffmpeg xuống `backend/storage/lives/`.

    Nhận cả link luồng trực tiếp (.m3u8/.flv/RTMP) lẫn link trang live
    (YouTube/TikTok...): link trang được phân giải bằng yt-dlp thành luồng thật
    trước khi ghi. Bỏ trống stream_url kèm channel_id để hệ thống tự kiểm tra
    kênh có đang live hay không (YouTube/TikTok; Douyin từ link phòng live).
    Chỉ ghi nội dung thuộc quyền của bạn."""
    stream_url = payload.stream_url.strip()
    channel = _owned_channel(db, user, payload.channel_id) if payload.channel_id else None
    if not stream_url:
        if channel is None:
            raise HTTPException(400, "Hãy nhập link buổi live hoặc chọn một kênh để tự kiểm tra live.")
        try:
            found_live = find_live_page(channel.url)
        except DownloadError as exc:
            raise HTTPException(400, str(exc)) from exc
        if not found_live:
            raise HTTPException(400, f"Kênh {channel.display_name} hiện chưa có live. "
                                     "Khi họ bắt đầu phát, hãy bấm lại nút này.")
        stream_url = found_live["page_url"]
        direct_stream = found_live.get("stream_url") or ""
    else:
        direct_stream = ""
    if direct_stream:
        # Douyin: API phong live da tra san luong truc tiep, ghi thang khong can phan giai lai.
        resolved = {"stream_url": direct_stream, "title": found_live.get("title") or "",
                    "page_url": stream_url}
    else:
        try:
            resolved = resolve_stream(stream_url)
        except DownloadError as exc:
            raise HTTPException(400, str(exc)) from exc
    direct_url = resolved["stream_url"]
    live = Live(user_id=user.id, channel_id=channel.id if channel else None,
                title=payload.title.strip() or resolved.get("title") or "Buổi ghi trực tiếp",
                stream_url=resolved.get("page_url") or stream_url, status="recording",
                started_at=iso(utcnow()))
    db.add(live)
    db.flush()
    out_dir = config.STORAGE_DIR / "lives"
    out_dir.mkdir(parents=True, exist_ok=True)
    out_path = out_dir / f"live-{live.id}.mp4"
    live.file_path = str(out_path)
    cmd = [config.FFMPEG_BIN, "-hide_banner", "-loglevel", "error",
           "-y", "-rw_timeout", "20000000",
           "-reconnect", "1", "-reconnect_streamed", "1", "-reconnect_delay_max", "5",
           "-i", direct_url,
           "-c", "copy", "-movflags", "+faststart", str(out_path)]
    log_fh = open(out_path.with_suffix(".log"), "ab")
    try:
        proc = subprocess.Popen(cmd, stdin=subprocess.PIPE,
                                stdout=subprocess.DEVNULL, stderr=log_fh)
    except FileNotFoundError:
        log_fh.close()
        live.status = "failed"
        db.commit()
        raise HTTPException(
            503, "Chưa cài ffmpeg trên máy. Hãy cài ffmpeg (có trong PATH) hoặc đặt FFMPEG_BIN rồi thử lại.") from None
    db.commit()
    db.refresh(live)
    _RECORDINGS[live.id] = (proc, time.monotonic(), log_fh)
    return live_out(live)


@app.post("/api/lives/{live_id}/stop")
def stop_live(live_id: int, db: Session = Depends(get_db),
              user: User = Depends(get_current_user)):
    live = _owned_live(db, user, live_id)
    if live.status == "recording" or live.id in _RECORDINGS:
        _finalize_recording(db, live, stop=True)
        db.refresh(live)
    return live_out(live)


@app.get("/api/lives/{live_id}/download")
def download_live(live_id: int, db: Session = Depends(get_db),
                  user: User = Depends(get_current_user)):
    live = _owned_live(db, user, live_id)
    if live.status == "recording" or live.id in _RECORDINGS:
        raise HTTPException(409, "Buổi live đang được ghi. Hãy bấm Dừng ghi trước khi tải file.")
    path = Path(live.file_path or "")
    if not path.is_file():
        raise HTTPException(404, "Chưa có file đã ghi cho buổi live này. Hãy dùng nút Ghi live ngay với link luồng trực tiếp.")
    return FileResponse(path, media_type="video/mp4", filename=f"live-{live.id}.mp4")


def _recorded_file_or_404(live: Live) -> Path:
    path = Path(live.file_path or "")
    if not path.is_file():
        raise HTTPException(404, "Chưa có file đã ghi cho buổi live này. Hãy dùng nút Ghi live ngay với link luồng trực tiếp.")
    return path


def _probe_duration(path: Path) -> float | None:
    """Đọc thời lượng thật của file bằng ffprobe (None nếu không đọc được)."""
    ffprobe = shutil.which("ffprobe")
    if not ffprobe:
        sibling = Path(config.FFMPEG_BIN).with_name("ffprobe")
        if sibling.is_file():
            ffprobe = str(sibling)
    if not ffprobe:
        return None
    try:
        out = subprocess.run(
            [ffprobe, "-v", "error", "-show_entries", "format=duration",
             "-of", "csv=p=0", str(path)],
            capture_output=True, text=True, timeout=30)
        return float(out.stdout.strip())
    except (OSError, ValueError, subprocess.TimeoutExpired):
        return None


@app.get("/api/lives/{live_id}/stream")
def stream_live(live_id: int, db: Session = Depends(get_db),
                user: User = Depends(get_current_user)):
    """Phát file đã ghi ngay trong trình duyệt (xem trước khi cắt đoạn)."""
    live = _owned_live(db, user, live_id)
    return FileResponse(_recorded_file_or_404(live), media_type="video/mp4")


@app.post("/api/lives/{live_id}/trim")
def trim_live(live_id: int, payload: LiveTrimIn, db: Session = Depends(get_db),
              user: User = Depends(get_current_user)):
    """Cắt đoạn [start_sec, end_sec] trong file đã ghi và trả file về máy.

    Mã hóa lại đoạn đã chọn (libx264) nên cắt đúng tới từng giây; đổi lại
    đoạn càng dài càng mất thời gian xử lý trước khi tải."""
    live = _owned_live(db, user, live_id)
    if live.status == "recording" or live.id in _RECORDINGS:
        raise HTTPException(409, "Buổi live đang được ghi. Hãy bấm Dừng ghi trước khi cắt.")
    src = _recorded_file_or_404(live)
    start = float(payload.start_sec)
    end = float(payload.end_sec)
    if start < 0 or end <= start:
        raise HTTPException(400, "Khoảng thời gian không hợp lệ: điểm kết thúc phải sau điểm bắt đầu.")
    real_duration = _probe_duration(src)
    if real_duration is not None:
        if start >= real_duration:
            raise HTTPException(400, f"Điểm bắt đầu nằm ngoài thời lượng video ({int(real_duration)} giây).")
        end = min(end, real_duration)
    clips_dir = src.parent / "clips"
    clips_dir.mkdir(parents=True, exist_ok=True)
    out_path = clips_dir / f"live-{live.id}_{int(round(start * 1000))}_{int(round(end * 1000))}.mp4"
    cmd = [config.FFMPEG_BIN, "-hide_banner", "-loglevel", "error", "-y",
           "-ss", f"{start:.3f}", "-i", str(src),
           "-t", f"{end - start:.3f}",
           "-c:v", "libx264", "-preset", "veryfast", "-crf", "20",
           "-c:a", "aac", "-b:a", "160k",
           "-movflags", "+faststart", str(out_path)]
    try:
        run = subprocess.run(cmd, capture_output=True)
    except FileNotFoundError:
        raise HTTPException(
            503, "Chưa cài ffmpeg trên máy. Hãy cài ffmpeg (có trong PATH) hoặc đặt FFMPEG_BIN rồi thử lại.") from None
    if run.returncode != 0 or not out_path.is_file() or out_path.stat().st_size == 0:
        out_path.unlink(missing_ok=True)
        raise HTTPException(500, "Không cắt được đoạn video này. Kiểm tra lại khoảng thời gian hoặc thử đoạn ngắn hơn.")
    return FileResponse(out_path, media_type="video/mp4",
                        filename=f"live-{live.id}-clip-{int(start)}-{int(end)}.mp4")


@app.delete("/api/lives/{live_id}")
def delete_live(live_id: int, db: Session = Depends(get_db),
                user: User = Depends(get_current_user)):
    live = _owned_live(db, user, live_id)
    entry = _RECORDINGS.pop(live.id, None)
    try:
        if entry and entry[0].poll() is None:
            entry[0].terminate()
    except Exception:
        pass
    if entry and len(entry) > 2:
        try:
            entry[2].close()
        except Exception:
            pass
    if getattr(live, "file_path", ""):
        try:
            Path(live.file_path).unlink(missing_ok=True)
        except OSError:
            pass
    db.delete(live)
    db.commit()
    return {"ok": True}


# --------------------------------------------------------------------------- #
# Hỗ trợ
# --------------------------------------------------------------------------- #
def _unread_count(db: Session, user: User) -> int:
    if user.role == "admin":
        return db.query(func.count(SupportMessage.id)).filter(
            SupportMessage.sender_role == "user",
            SupportMessage.read_by_admin_at.is_(None)).scalar() or 0
    return db.query(func.count(SupportMessage.id)).filter(
        SupportMessage.user_id == user.id, SupportMessage.sender_role == "admin",
        SupportMessage.read_by_user_at.is_(None)).scalar() or 0


@app.get("/api/support/messages")
def support_messages(user_id: int | None = Query(None),
                     db: Session = Depends(get_db),
                     user: User = Depends(get_current_user)):
    if user.role == "admin":
        if not user_id:
            raise HTTPException(400, "Admin cần chọn người dùng (user_id).")
        target = user_id
    else:
        target = user.id
    rows = (db.query(SupportMessage).filter(SupportMessage.user_id == target)
            .order_by(SupportMessage.id.asc()).limit(500).all())
    now = utcnow()
    changed = False
    for m in rows:
        if user.role == "admin" and m.sender_role == "user" and m.read_by_admin_at is None:
            m.read_by_admin_at = now
            changed = True
        if user.role != "admin" and m.sender_role == "admin" and m.read_by_user_at is None:
            m.read_by_user_at = now
            changed = True
    if changed:
        db.commit()
    return [support_out(m) for m in rows]


@app.post("/api/support/messages", status_code=201)
def support_send(payload: SupportCreate, db: Session = Depends(get_db),
                 user: User = Depends(get_current_user)):
    body = payload.body.strip()
    if not body:
        raise HTTPException(400, "Nội dung tin nhắn trống.")
    if user.role == "admin":
        if not payload.user_id:
            raise HTTPException(400, "Admin cần chọn người dùng để trả lời.")
        target = db.get(User, payload.user_id)
        if not target:
            raise HTTPException(404, "Người dùng không tồn tại.")
        target_id, role = target.id, "admin"
    else:
        target_id, role = user.id, "user"
    msg = SupportMessage(user_id=target_id, sender_role=role, body=body[:4000])
    db.add(msg)
    db.commit()
    db.refresh(msg)
    return support_out(msg)


@app.get("/api/support/unread")
def support_unread(db: Session = Depends(get_db),
                   user: User = Depends(get_current_user)):
    return {"unread": int(_unread_count(db, user))}


@app.post("/api/support/read")
def support_read(user_id: int | None = None, db: Session = Depends(get_db),
                 user: User = Depends(get_current_user)):
    now = utcnow()
    if user.role == "admin" and user_id:
        db.query(SupportMessage).filter(
            SupportMessage.user_id == user_id,
            SupportMessage.sender_role == "user",
            SupportMessage.read_by_admin_at.is_(None)).update(
            {"read_by_admin_at": now}, synchronize_session=False)
    elif user.role != "admin":
        db.query(SupportMessage).filter(
            SupportMessage.user_id == user.id,
            SupportMessage.sender_role == "admin",
            SupportMessage.read_by_user_at.is_(None)).update(
            {"read_by_user_at": now}, synchronize_session=False)
    db.commit()
    return {"unread": int(_unread_count(db, user))}


# --------------------------------------------------------------------------- #
# Admin
# --------------------------------------------------------------------------- #
@app.get("/api/admin/stats")
def admin_stats(db: Session = Depends(get_db), _admin: User = Depends(get_admin)):
    revenue = db.query(func.coalesce(func.sum(PaymentOrder.amount), 0)).filter(
        PaymentOrder.status == "confirmed").scalar() or 0
    return {
        "users": db.query(func.count(User.id)).scalar() or 0,
        "channels": db.query(func.count(Channel.id)).scalar() or 0,
        "videos": db.query(func.count(Video.id)).scalar() or 0,
        "lives": db.query(func.count(Live.id)).scalar() or 0,
        "orders_pending": db.query(func.count(PaymentOrder.id)).filter(
            PaymentOrder.status.in_(["pending", "awaiting_confirm"])).scalar() or 0,
        "revenue": int(revenue),
        "support_unread": int(_unread_count(db, _admin)),
    }


@app.get("/api/admin/users")
def admin_users(db: Session = Depends(get_db), _admin: User = Depends(get_admin)):
    rows = db.query(User).order_by(User.created_at.desc()).limit(500).all()
    out = []
    for u in rows:
        plan, _sub = active_subscription(db, u)
        d = user_out(u)
        d["plan_slug"] = plan.slug if plan else "free"
        d["plan_name"] = plan.name if plan else "Miễn phí"
        d["channels_count"] = db.query(func.count(Channel.id)).filter(
            Channel.user_id == u.id).scalar() or 0
        out.append(d)
    return out


@app.patch("/api/admin/users/{user_id}")
def admin_patch_user(user_id: int, payload: AdminUserPatch,
                     db: Session = Depends(get_db),
                     admin: User = Depends(get_admin)):
    target = db.get(User, user_id)
    if not target:
        raise HTTPException(404, "Người dùng không tồn tại.")
    if target.id == admin.id and payload.is_active is False:
        raise HTTPException(400, "Không thể tự khóa tài khoản admin đang đăng nhập.")
    if payload.is_active is not None:
        target.is_active = payload.is_active
    if payload.role in ("user", "admin"):
        target.role = payload.role
    db.commit()
    db.refresh(target)
    return user_out(target)


@app.get("/api/admin/orders")
def admin_orders(db: Session = Depends(get_db), _admin: User = Depends(get_admin)):
    rows = db.query(PaymentOrder).order_by(PaymentOrder.id.desc()).limit(200).all()
    out = []
    for o in rows:
        d = order_out(o)
        owner = db.get(User, o.user_id)
        d["username"] = owner.username if owner else ""
        out.append(d)
    return out


@app.post("/api/admin/orders/{order_id}/approve")
def admin_approve(order_id: int, db: Session = Depends(get_db),
                  _admin: User = Depends(get_admin)):
    order = db.get(PaymentOrder, order_id)
    if not order:
        raise HTTPException(404, "Đơn hàng không tồn tại.")
    if order.status not in ("pending", "awaiting_confirm"):
        raise HTTPException(400, "Đơn hàng không ở trạng thái chờ duyệt.")
    activate_order(db, order)
    db.commit()
    db.refresh(order)
    return order_out(order)


@app.post("/api/admin/orders/{order_id}/reject")
def admin_reject(order_id: int, db: Session = Depends(get_db),
                 _admin: User = Depends(get_admin)):
    order = db.get(PaymentOrder, order_id)
    if not order:
        raise HTTPException(404, "Đơn hàng không tồn tại.")
    if order.status not in ("pending", "awaiting_confirm"):
        raise HTTPException(400, "Đơn hàng không ở trạng thái chờ duyệt.")
    order.status = "rejected"
    db.commit()
    db.refresh(order)
    return order_out(order)


@app.get("/api/admin/support/inbox")
def admin_inbox(db: Session = Depends(get_db), _admin: User = Depends(get_admin)):
    user_ids = [r[0] for r in db.query(SupportMessage.user_id).distinct().all()]
    out = []
    for uid in user_ids:
        owner = db.get(User, uid)
        last = (db.query(SupportMessage).filter(SupportMessage.user_id == uid)
                .order_by(SupportMessage.id.desc()).first())
        unread = db.query(func.count(SupportMessage.id)).filter(
            SupportMessage.user_id == uid, SupportMessage.sender_role == "user",
            SupportMessage.read_by_admin_at.is_(None)).scalar() or 0
        out.append({
            "user_id": uid, "username": owner.username if owner else str(uid),
            "last_message": last.body if last else "",
            "last_at": iso(last.created_at) if last else None,
            "unread": int(unread),
        })
    out.sort(key=lambda x: x["last_at"] or "", reverse=True)
    return out


# --------------------------------------------------------------------------- #
# Phục vụ frontend đã build (nếu có) — production một cổng duy nhất
# --------------------------------------------------------------------------- #
@app.get("/{full_path:path}", include_in_schema=False)
def spa_fallback(full_path: str):
    if full_path.startswith("api/"):
        raise HTTPException(404, "Không tìm thấy API.")
    candidate = (FRONTEND_DIST / full_path) if full_path else FRONTEND_DIST / "index.html"
    if full_path and candidate.is_file() and FRONTEND_DIST in candidate.resolve().parents:
        return FileResponse(candidate)
    index = FRONTEND_DIST / "index.html"
    if index.is_file():
        return FileResponse(index)
    return JSONResponse(content={
        "name": "TikDou Clone API", "status": "running",
        "hint": "Chạy frontend riêng bằng: cd frontend && npm run dev (cổng 5174).",
        "docs": "/docs",
    })
