# -*- coding: utf-8 -*-
"""Dữ liệu khởi tạo: 4 gói giá, tài khoản admin và người dùng demo (chỉ lần đầu)."""
import json

from sqlalchemy.orm import Session

from . import config
from .models import Channel, Live, Plan, User, Video
from .security import hash_password

PLANS = [
    {
        "slug": "free", "name": "Miễn phí", "tagline": "Dành cho người làm quen",
        "monthly_price": 0, "max_channels": 1, "storage_gb": 10, "sort_order": 0,
        "features": ["Tạo tài khoản tự động kích hoạt", "Quản lý tối đa 1 kênh",
                     "Lưu trữ tối đa 10GB"],
    },
    {
        "slug": "khoidau", "name": "Khởi đầu", "tagline": "Dành cho người làm quen",
        "monthly_price": 109000, "max_channels": 5, "storage_gb": 50, "sort_order": 1,
        "features": ["Quản lý tối đa 5 kênh", "Tải video tối đa 5 kênh",
                     "Tải live tối đa 5 kênh", "Lưu trữ tối đa 50GB"],
    },
    {
        "slug": "taptanh", "name": "Tập tành", "tagline": "Dành cho người mới",
        "monthly_price": 199000, "max_channels": 10, "storage_gb": 100, "sort_order": 2,
        "features": ["Quản lý tối đa 10 kênh", "Tải video tối đa 10 kênh",
                     "Tải live tối đa 10 kênh", "Lưu trữ tối đa 100GB"],
    },
    {
        "slug": "lamquen", "name": "Làm quen", "tagline": "Người dùng thường xuyên",
        "monthly_price": 339000, "max_channels": 20, "storage_gb": 200, "sort_order": 3,
        "is_popular": True,
        "features": ["Quản lý tối đa 20 kênh", "Tải video tối đa 20 kênh",
                     "Tải live tối đa 20 kênh", "Lưu trữ tối đa 200GB"],
    },
]


def _get_or_create_user(db: Session, username: str, password: str, role: str,
                        fullname: str = "") -> User:
    user = db.query(User).filter(User.username == username).first()
    if not user:
        user = User(username=username, password_hash=hash_password(password),
                    role=role, fullname=fullname)
        db.add(user)
        db.flush()
    return user


def seed_all(db: Session) -> None:
    changed = False
    for p in PLANS:
        if not db.query(Plan).filter(Plan.slug == p["slug"]).first():
            kwargs = {k: v for k, v in p.items() if k not in ("features", "is_popular")}
            db.add(Plan(features=json.dumps(p["features"], ensure_ascii=False),
                        is_popular=p.get("is_popular", False), **kwargs))
            changed = True

    _get_or_create_user(db, config.ADMIN_USERNAME, config.ADMIN_PASSWORD, "admin", "Quản trị viên")
    changed = True

    if config.SEED_DEMO:
        demo = _get_or_create_user(db, config.DEMO_USERNAME, config.DEMO_PASSWORD,
                                   "user", "Người dùng demo")
        if not db.query(Channel).filter(Channel.user_id == demo.id).first():
            ch = Channel(
                user_id=demo.id, platform="youtube",
                url="https://www.youtube.com/@YouTube",
                username="YouTube", display_name="YouTube (kênh demo)",
                description="Kênh mẫu để bạn thấy giao diện thư viện. Xóa kênh này và thêm kênh của bạn.",
                auto_video=True, auto_live=True,
            )
            db.add(ch)
            db.flush()
            samples = [
                ("Video demo — phim ngắn chất lượng cao",
                 "https://www.youtube.com/watch?v=aqz-KE-bpKQ", 596),
                ("Video demo — nội dung mẫu trong thư viện",
                 "https://www.youtube.com/watch?v=eRsGy_CvkWs", 195),
            ]
            for title, src, dur in samples:
                db.add(Video(user_id=demo.id, channel_id=ch.id, source_url=src,
                             title=title, uploader="YouTube (demo)", duration_sec=dur,
                             ext="mp4", status="synced"))
            db.add(Live(user_id=demo.id, channel_id=ch.id,
                        title="Buổi live demo đã kết thúc",
                        stream_url="https://www.youtube.com/@YouTube",
                        status="ended", duration_sec=3600, started_at="demo"))
            changed = True

    if changed:
        db.commit()
