# -*- coding: utf-8 -*-
"""Kiểm thử đầu-cuối chống máy chủ đang chạy thật (backend + frontend tĩnh).

Chạy:  python tests/e2e_live.py [base_url]   (mặc định http://127.0.0.1:8001)
Máy chủ phải đang chạy (uvicorn). Bước đồng bộ kênh và tải thử cần mạng.
"""
import os
import sys

import httpx

BASE = sys.argv[1] if len(sys.argv) > 1 else "http://127.0.0.1:8001"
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
    with httpx.Client(base_url=BASE, timeout=180) as c:
        r = c.get("/api/health")
        check("health", r.status_code == 200, r.text[:200])
        r = c.get("/")
        check("frontend dist duoc backend phuc vu", r.status_code == 200 and "<div id=\"root\">" in r.text, r.text[:200])

        r = c.post("/api/auth/login", json={"username": "demo", "password": "Demo@123"})
        check("dang nhap demo (cookie)", r.status_code == 200, r.text[:300])
        me = c.get("/api/auth/me").json()
        check("me co goi", me.get("subscription", {}).get("plan") is not None, str(me)[:300])

        channels = c.get("/api/channels").json()
        check("demo co >=1 kenh", len(channels) >= 1, str(channels)[:300])
        videos_before = c.get("/api/videos").json()["total"]
        check("demo co video mau", videos_before >= 1, str(videos_before))

        # Tai nhanh: phan giai video that + tai thu vai chunk dau tien qua proxy
        r = c.post("/api/download/parse", json={"url": "https://www.youtube.com/watch?v=aqz-KE-bpKQ"})
        check("parse video YouTube that", r.status_code == 200, r.text[:400])
        data = r.json()
        check("co dinh dang video", bool(data.get("video_formats")), str(data.get("title")))
        # (a) Proxy file truc tiep: chon luong nho, khong phai manifest HLS.
        direct = next((f for f in data["video_formats"] if f.get("kind") == "combined"), None) \
            or (data["audio_formats"][0] if data["audio_formats"] else None)
        got = 0
        if direct is None:
            check("co dinh dang truc tiep de thu proxy", False, "khong co combined/audio")
        else:
            with c.stream("GET", "/api/download/stream",
                          params={"url": direct["url"], "filename": "thu-nghiem." + (direct["ext"] or "mp4")}) as resp:
                check("stream proxy tra 200 + attachment",
                      resp.status_code == 200 and "attachment" in resp.headers.get("content-disposition", ""),
                      str(resp.status_code))
                for chunk in resp.iter_bytes(65536):
                    got += len(chunk)
                    if got >= 262144:
                        break
            check("tai thu duoc >=256KB qua proxy", got >= 262144, f"got={got}")

        # (b) Tai + gop hinh/tieng qua yt-dlp/ffmpeg ở chất lượng nhỏ (360p) cho nhanh.
        got_m = 0
        with c.stream("GET", "/api/download/merged",
                      params={"url": data["webpage_url"], "height": 360,
                              "filename": "thu-nghiem-360.mp4"}) as resp:
            check("merged tra 200 + attachment",
                  resp.status_code == 200 and "attachment" in resp.headers.get("content-disposition", ""),
                  str(resp.status_code))
            for chunk in resp.iter_bytes(65536):
                got_m += len(chunk)
                if got_m >= 262144:
                    break
        check("tai thu ban gop duoc >=256KB", got_m >= 262144, f"got={got_m}")

        # Ghi livestream that bang ffmpeg tu luong HLS mau cong khai, dung ghi, tai thu file
        r = c.post("/api/lives/record", json={
            "title": "Buoi ghi e2e",
            "stream_url": "https://devstreaming-cdn.apple.com/videos/streaming/examples/img_bipbop_adv_example_ts/master.m3u8"})
        check("bat dau ghi live that (ffmpeg)", r.status_code == 201, r.text[:300])
        rec_id = r.json()["id"]
        import time as _time
        _time.sleep(12)
        r = c.post(f"/api/lives/{rec_id}/stop")
        check("dung ghi live -> ended + co file", r.json()["status"] == "ended" and r.json().get("has_file"), r.text[:300])
        got2 = 0
        with c.stream("GET", f"/api/lives/{rec_id}/download") as resp:
            check("tai file live da ghi tra 200", resp.status_code == 200, str(resp.status_code))
            for chunk in resp.iter_bytes(65536):
                got2 += len(chunk)
                if got2 >= 65536:
                    break
        check("tai thu duoc file live da ghi", got2 >= 65536, f"got={got2}")
        c.delete(f"/api/lives/{rec_id}")

        # Dong bo kenh demo that qua mang
        ch = channels[0]
        r = c.post(f"/api/channels/{ch['id']}/sync")
        check("dong bo kenh that", r.status_code == 200 and r.json().get("fetched", 0) > 0, r.text[:400])
        videos_after = c.get("/api/videos").json()["total"]
        check("thu vien video sau dong bo khong giam", videos_after >= videos_before,
              f"{videos_before} -> {videos_after}")

        c.post("/api/auth/logout")

    with httpx.Client(base_url=BASE, timeout=60) as admin:
        r = admin.post("/api/auth/login", json={"username": "admin", "password": os.getenv("ADMIN_PASSWORD", "Admin@123")})
        check("dang nhap admin", r.status_code == 200, r.text[:200])
        r = admin.get("/api/admin/stats")
        check("admin stats", r.status_code == 200 and r.json()["users"] >= 2, r.text[:300])

    print(f"\nKet qua: {passed} PASS, {failed} FAIL")
    return 1 if failed else 0


if __name__ == "__main__":
    raise SystemExit(main())
