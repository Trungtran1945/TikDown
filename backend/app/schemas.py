# -*- coding: utf-8 -*-
"""Schema vào/ra của API (Pydantic)."""
from typing import Optional

from pydantic import BaseModel, Field


class RegisterIn(BaseModel):
    username: str
    password: str
    fullname: str = ""
    email: str = ""
    phone: str = ""
    address: str = ""


class LoginIn(BaseModel):
    username: str
    password: str
    remember: bool = True


class UpdateMeIn(BaseModel):
    fullname: Optional[str] = None
    email: Optional[str] = None
    phone: Optional[str] = None
    address: Optional[str] = None


class ChangePasswordIn(BaseModel):
    current_password: str
    new_password: str


class ForgotPasswordIn(BaseModel):
    username: str


class ResetPasswordIn(BaseModel):
    username: str
    code: str
    new_password: str


class UserOut(BaseModel):
    id: int
    username: str
    fullname: str = ""
    email: str = ""
    phone: str = ""
    address: str = ""
    role: str = "user"
    is_active: bool = True
    created_at: Optional[str] = None


class ParseIn(BaseModel):
    url: str


class ChannelCreate(BaseModel):
    url: str
    display_name: str = ""
    auto_video: bool = True
    auto_live: bool = True


class ChannelUpdate(BaseModel):
    display_name: Optional[str] = None
    auto_video: Optional[bool] = None
    auto_live: Optional[bool] = None


class VideoPatch(BaseModel):
    title: Optional[str] = None


class LiveCreate(BaseModel):
    channel_id: Optional[int] = None
    title: str = ""
    stream_url: str = ""
    status: str = "ended"


class LiveRecordIn(BaseModel):
    channel_id: Optional[int] = None
    title: str = ""
    # Để trống kèm channel_id: backend tự kiểm tra kênh có đang live hay không.
    stream_url: str = ""


class LiveTrimIn(BaseModel):
    start_sec: float
    end_sec: float


class OrderCreate(BaseModel):
    kind: str = Field(pattern="^(plan|addon)$")
    plan_slug: str = ""
    months: int = 1
    gb: int = 0


class SupportCreate(BaseModel):
    body: str
    user_id: Optional[int] = None  # admin gửi thay cho một user


class AdminUserPatch(BaseModel):
    is_active: Optional[bool] = None
    role: Optional[str] = None
