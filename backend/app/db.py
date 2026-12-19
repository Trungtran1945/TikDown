# -*- coding: utf-8 -*-
"""Kết nối SQLite + khởi tạo bảng + dữ liệu mẫu lần đầu."""
from sqlalchemy import create_engine, inspect, text
from sqlalchemy.orm import sessionmaker

from .config import DATABASE_URL
from .models import Base

connect_args = {"check_same_thread": False} if DATABASE_URL.startswith("sqlite") else {}
engine = create_engine(DATABASE_URL, connect_args=connect_args)
SessionLocal = sessionmaker(bind=engine, autoflush=False, expire_on_commit=False)


def get_db():
    db = SessionLocal()
    try:
        yield db
    finally:
        db.close()


def _migrate_local_columns() -> None:
    """Bổ sung cột mới cho DB SQLite cũ (chạy local, không cần Alembic)."""
    insp = inspect(engine)
    if "lives" in insp.get_table_names():
        cols = {c["name"] for c in insp.get_columns("lives")}
        if "file_path" not in cols:
            with engine.begin() as conn:
                conn.execute(text(
                    "ALTER TABLE lives ADD COLUMN file_path VARCHAR(512) DEFAULT ''"))


def init_db() -> None:
    Base.metadata.create_all(bind=engine)
    _migrate_local_columns()
    from .seed import seed_all  # import muộn để tránh vòng lặp

    db = SessionLocal()
    try:
        seed_all(db)
    finally:
        db.close()
