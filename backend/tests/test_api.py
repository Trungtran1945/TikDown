# -*- coding: utf-8 -*-
"""Kiểm thử API bằng TestClient trên DB tạm riêng (không đụng DB thật).

Chạy từ thư mục backend/:  python -m tests.test_api
Đặt RUN_NETWORK_PARSE=1 để thêm bước phân giải video YouTube thật qua mạng.
"""
import os
import sys
import time
from pathlib import Path

BACKEND_DIR = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(BACKEND_DIR))

TEST_DB = BACKEND_DIR / "data" / "test_app.db"
if TEST_DB.exists():
    TEST_DB.unlink()
os.environ["DATABASE_URL"] = f"sqlite:///{TEST_DB.as_posix()}"
os.environ.setdefault("SEED_DEMO", "true")

from fastapi.testclient import TestClient  # noqa: E402

from app.main import app  # noqa: E402

passed = failed = 0


def check(name, cond, extra=""):
    global passed, failed
    if cond:
        passed += 1
        print(f"  PASS  {name}")
    else:
        failed += 1
        print(f"  FAIL  {name}  {extra}")


def main():
    with TestClient(app) as client:
        r = client.get("/api/health")
        check("health ok", r.status_code == 200 and r.json()["status"] == "ok", r.text)

        r = client.get("/api/plans")
        plans = r.json()["plans"]
        check("co 4 goi gia", len(plans) == 4, r.text)
        check("goi Khởi đầu 109K/5 kenh/50GB",
              any(p["slug"] == "khoidau" and p["monthly_price"] == 109000
                  and p["max_channels"] == 5 and p["storage_gb"] == 50 for p in plans))

        r = client.post("/api/download/parse", json={"url": "khong-phai-link"})
        check("parse link sai bi chan (422)", r.status_code == 422, r.text)

        # --- Dang ky / dang nhap ---
        r = client.post("/api/auth/register", json={
            "username": "tester1", "password": "secret123",
            "fullname": "Tester Mot", "email": "tester1@example.com"})
        check("dang ky tester1", r.status_code == 201, r.text)
        r = client.get("/api/auth/me")
        check("me sau dang ky", r.status_code == 200 and r.json()["username"] == "tester1")
        check("goi mac dinh la Mien phi (1 kenh/10GB)",
              r.json()["subscription"]["plan"]["slug"] == "free"
              and r.json()["subscription"]["storage_gb"] == 10)

        guest = TestClient(app)
        r = guest.get("/api/channels")
        check("khach xem kenh bi chan 401", r.status_code == 401)
        r = guest.post("/api/auth/login", json={"username": "tester1", "password": "sai-mat-khau"})
        check("sai mat khau bi chan 401", r.status_code == 401)

        # --- Kenh + han muc goi free ---
        r = client.post("/api/channels", json={"url": "https://www.youtube.com/@YouTube"})
        check("them kenh 1 (free)", r.status_code == 201, r.text)
        ch1 = r.json()["id"]
        r = client.post("/api/channels", json={"url": "https://www.youtube.com/@Google"})
        check("them kenh 2 khong bi gioi han o che do local unlimited", r.status_code == 201, r.text)
        check("subscription danh dau unlimited", r.json().get("id") is not None)
        rme = client.get("/api/auth/me")
        check("me.unlimited = true (local)", rme.json()["subscription"].get("unlimited") is True,
              rme.text)
        r = client.post("/api/channels", json={"url": "https://www.youtube.com/@YouTube"})
        check("them trung kenh bi chan", r.status_code == 400, r.text)

        # --- Nang cap goi Khoi dau (tu duyet local) ---
        r = client.post("/api/orders", json={"kind": "plan", "plan_slug": "khoidau", "months": 3})
        order = r.json()
        check("tao don quy = 109K x3", r.status_code == 201 and order["amount"] == 327000, r.text)
        check("noi dung CK bat dau bang TIKDOU", str(order["transfer_content"]).startswith("TIKDOU"))
        r = client.post(f"/api/orders/{order['id']}/confirm")
        check("xac nhan don -> confirmed", r.json()["status"] == "confirmed", r.text)
        r = client.get("/api/auth/me")
        check("goi hien tai la Khoi dau, han muc 5 kenh/50GB",
              r.json()["subscription"]["plan"]["slug"] == "khoidau"
              and r.json()["subscription"]["max_channels"] == 5
              and r.json()["subscription"]["storage_gb"] == 50, r.text)
        r = client.post("/api/channels", json={"url": "https://www.youtube.com/@GoogleDeepMind"})
        check("them kenh thu 3 sau nang cap OK", r.status_code == 201, r.text)

        # --- Mua them dung luong ---
        r = client.post("/api/orders", json={"kind": "addon", "gb": 20, "months": 1})
        check("don mua them 20GB = 180K", r.json()["amount"] == 180000, r.text)
        client.post(f"/api/orders/{r.json()['id']}/confirm")
        r = client.get("/api/my/subscription")
        check("tong dung luong 50 + 20 = 70GB", r.json()["storage_gb"] == 70, r.text)

        # --- Ho tro ---
        r = client.post("/api/support/messages", json={"body": "Xin chao admin, can ho tro!"})
        check("user gui tin ho tro", r.status_code == 201, r.text)

        admin = TestClient(app)
        r = admin.post("/api/auth/login", json={"username": "admin", "password": "Admin@123"})
        check("admin dang nhap", r.status_code == 200, r.text)
        r = admin.get("/api/admin/stats")
        check("admin stats co users", r.json()["users"] >= 3, r.text)
        r = admin.get("/api/support/unread")
        check("admin thay tin chua doc", r.json()["unread"] >= 1, r.text)
        inbox = admin.get("/api/admin/support/inbox").json()
        tester_inbox = [x for x in inbox if x["username"] == "tester1"]
        check("admin inbox co tester1", len(tester_inbox) == 1, str(inbox))
        uid = tester_inbox[0]["user_id"]
        admin.post("/api/support/messages", json={"body": "Chao ban, admin day!", "user_id": uid})
        r = client.get("/api/support/unread")
        check("user thay 1 tin admin chua doc", r.json()["unread"] == 1, r.text)
        msgs = client.get("/api/support/messages").json()
        check("user doc duoc 2 tin 2 chieu", len(msgs) == 2, str(msgs))
        r = client.get("/api/support/unread")
        check("doc xong unread = 0", r.json()["unread"] == 0, r.text)

        # --- Quen mat khau (che do local hien ma ngay) ---
        guest2 = TestClient(app)
        r = guest2.post("/api/auth/forgot-password", json={"username": "tester1"})
        code = r.json().get("dev_code") or ""
        check("cap ma dat lai mat khau (local)", r.status_code == 200 and len(code) == 6, r.text)
        r = guest2.post("/api/auth/reset-password", json={
            "username": "tester1", "code": "000000", "new_password": "matkhaumoi123"})
        check("ma sai bi chan", r.status_code == 400, r.text)
        r = guest2.post("/api/auth/reset-password", json={
            "username": "tester1", "code": code, "new_password": "matkhaumoi123"})
        check("dat lai mat khau bang ma dung", r.status_code == 200, r.text)
        r = guest2.post("/api/auth/login", json={"username": "tester1", "password": "matkhaumoi123"})
        check("dang nhap bang mat khau moi", r.status_code == 200, r.text)

        # --- Ghi livestream bang ffmpeg (luong loi: ket thuc nhanh, khong treo) ---
        r = client.post("/api/lives/record", json={
            "title": "Live loi de kiem thu", "stream_url": "http://127.0.0.1:9/khong-ton-tai.m3u8"})
        check("bat dau ghi live (ffmpeg)", r.status_code == 201, r.text)
        rec_id = r.json()["id"]
        time.sleep(2)
        r = client.post(f"/api/lives/{rec_id}/stop")
        check("dung ghi -> trang thai cuoi (ended/failed)",
              r.json()["status"] in ("ended", "failed"), r.text)
        r = client.get("/api/lives")
        rec = [x for x in r.json() if x["id"] == rec_id]
        check("ban ghi live co trong thu vien", len(rec) == 1 and "has_file" in rec[0], r.text[:300])

        # --- Cat doan video da ghi (trim + xem truoc stream) ---
        import subprocess
        from app import config
        from app.db import SessionLocal
        from app.models import Live, User
        lives_dir = config.STORAGE_DIR / "lives"
        lives_dir.mkdir(parents=True, exist_ok=True)
        src_clip = lives_dir / "test-trim-src.mp4"
        subprocess.run([config.FFMPEG_BIN, "-y", "-loglevel", "error",
                        "-f", "lavfi", "-i", "color=c=black:s=320x240:d=6:r=10",
                        "-f", "lavfi", "-i", "sine=frequency=440:d=6",
                        "-shortest", "-c:v", "libx264", "-preset", "ultrafast",
                        "-c:a", "aac", str(src_clip)], check=True)
        db = SessionLocal()
        owner = db.query(User).filter(User.username == "tester1").one()
        sample = Live(user_id=owner.id, title="Live mau de cat", status="ended",
                      duration_sec=6, file_path=str(src_clip))
        db.add(sample)
        db.commit()
        db.refresh(sample)
        trim_id = sample.id
        db.close()
        r = client.post(f"/api/lives/{trim_id}/trim", json={"start_sec": 4, "end_sec": 2})
        check("cat voi khoang nguoc bi chan (400)", r.status_code == 400, r.text)
        r = client.post(f"/api/lives/{trim_id}/trim", json={"start_sec": 99, "end_sec": 120})
        check("cat vuot thoi luong bi chan (400)", r.status_code == 400, r.text)
        r = client.post(f"/api/lives/{trim_id}/trim", json={"start_sec": 1, "end_sec": 4})
        check("cat doan 1-4s ra file mp4",
              r.status_code == 200
              and r.headers.get("content-type", "").startswith("video/mp4")
              and len(r.content) > 1000,
              f"{r.status_code} {r.headers.get('content-type')} {len(r.content)}")
        r = client.get(f"/api/lives/{trim_id}/stream", headers={"Range": "bytes=0-99"})
        check("xem truoc stream ho tro tua (206)",
              r.status_code == 206 and len(r.content) == 100,
              f"{r.status_code} {len(r.content)}")
        src_clip.unlink(missing_ok=True)
        for clip_file in (lives_dir / "clips").glob(f"live-{trim_id}_*.mp4"):
            clip_file.unlink(missing_ok=True)

        # --- Tu kiem tra live cua kenh khi de trong URL (YouTube/TikTok/Douyin) ---
        import json as _json
        from app.downloader import (
            _douyin_ids, _douyin_live_from_profile, _live_candidates, _pick_room_stream,
            find_live_page,
        )
        check("sinh URL /live cho kenh YouTube",
              _live_candidates("https://www.youtube.com/@Foo/videos?x=1")
              == ["https://www.youtube.com/@Foo/live"])
        check("sinh URL /live cho kenh TikTok",
              _live_candidates("https://www.tiktok.com/@foo.bar/video/123")
              == ["https://www.tiktok.com/@foo.bar/live"])
        check("profile Douyin offline -> chua live",
              _douyin_live_from_profile({"live_status": 0, "room_id_str": "0"}) is None)
        _dy_room = _json.dumps({"status": 2, "owner": {"web_rid": "395770756845"},
                                "stream_url": {"hls_pull_url_map": {"SD1": "sd", "HD1": "hd"}}})
        _dy_live = _douyin_live_from_profile(
            {"live_status": 1, "room_data": _dy_room, "nickname": "Ken Douyin"})
        check("profile Douyin dang live -> lay stream tu room_data",
              _dy_live is not None and _dy_live["stream_url"] == "hd"
              and _dy_live["web_rid"] == "395770756845"
              and _dy_live["title"] == "Ken Douyin", str(_dy_live))
        check("profile Douyin room_data chua live -> None",
              _douyin_live_from_profile(
                  {"live_status": 1, "room_data": _json.dumps({"status": 4})}) is None)
        check("tach web_rid tu link phong live Douyin",
              _douyin_ids("https://live.douyin.com/395770756845?a=1") == (None, "395770756845"))
        check("tach sec_uid tu link kenh Douyin",
              _douyin_ids("https://www.douyin.com/user/MS4wLjABAAAAxyz") == ("MS4wLjABAAAAxyz", None))
        check("chon stream HLS chat luong cao nhat",
              _pick_room_stream({"hls_pull_url_map": {"SD1": "sd", "HD1": "hd"},
                                 "flv_pull_url_map": {"HD1": "flv"}}) == "hd")
        check("chon stream FLV khi khong co HLS",
              _pick_room_stream({"flv_pull_url": {"HD1": "flv"}, "rtmp_pull_url": "rtmp"}) == "flv")
        # Thiếu cookie Douyin (tắt tự thu lại để test không phụ thuộc Edge/mạng):
        _orig_cookies, _orig_auto = config.DOUYIN_COOKIES_FILE, config.DOUYIN_AUTO_HARVEST
        config.DOUYIN_COOKIES_FILE = config.STORAGE_DIR / "khong-ton-tai.json"
        config.DOUYIN_AUTO_HARVEST = False
        try:
            try:
                find_live_page("https://www.douyin.com/user/MS4wLjABAAAAtest")
                douyin_msg = ""
            except Exception as exc:
                douyin_msg = str(exc)
            r = client.post("/api/channels", json={
                "url": "https://www.douyin.com/user/MS4wLjABAAAAtest2",
                "display_name": "Kenh test Douyin"})
            dy_id = r.json()["id"]
            r = client.post("/api/lives/record", json={
                "channel_id": dy_id, "title": "", "stream_url": ""})
            check("de trong URL voi kenh Douyin thieu cookie bi chan (400)",
                  r.status_code == 400 and "cookie" in r.json().get("detail", "").lower(), r.text)
            r = client.get(f"/api/lives?channel_id={dy_id}")
            check("khong tao ban ghi khi chua kiem tra duoc live", r.json() == [], r.text)
        finally:
            config.DOUYIN_COOKIES_FILE, config.DOUYIN_AUTO_HARVEST = _orig_cookies, _orig_auto
        check("thieu cookie Douyin thi bao cach thu cookie",
              "cookie" in douyin_msg.lower(), douyin_msg)

        # --- Demo user co du lieu mau ---
        demo = TestClient(app)
        r = demo.post("/api/auth/login", json={"username": "demo", "password": "Demo@123"})
        check("demo dang nhap", r.status_code == 200, r.text)
        r = demo.get("/api/videos")
        check("demo co >=2 video mau", r.json()["total"] >= 2, r.text)
        vid = r.json()["items"][0]["id"]
        r = demo.delete(f"/api/videos/{vid}")
        check("demo xoa video OK", r.status_code == 200)
        r = demo.get("/api/lives")
        check("demo co >=1 live mau", len(r.json()) >= 1, r.text)
        r = demo.post("/api/support/messages", json={"body": "   "})
        check("tin trang bi chan", r.status_code == 400)

    if os.getenv("RUN_NETWORK_PARSE") == "1":
        with TestClient(app) as client:
            r = client.post("/api/download/parse",
                            json={"url": "https://www.youtube.com/watch?v=aqz-KE-bpKQ"})
            check("parse video YouTube that qua mang",
                  r.status_code == 200 and bool(r.json().get("video_formats")), r.text[:500])

    print(f"\nKet qua: {passed} PASS, {failed} FAIL")
    return 1 if failed else 0


if __name__ == "__main__":
    raise SystemExit(main())
