# -*- coding: utf-8 -*-
"""Khung ghi livestream bằng ffmpeg — dùng khi bạn tự vận hành máy chủ ghi live.

Ví dụ:
  python record_live.py --url "https://.../stream.flv" --output storage/lives/demo.mp4
  python record_live.py --url "https://.../playlist.m3u8" --seconds 3600

Yêu cầu: cài ffmpeg (có trong PATH). URL luồng lấy từ nền tảng nguồn bằng
yt-dlp --get-url nếu cần. Bản clone này KHÔNG tự ghi live 24/7 trên máy của bạn;
script này là điểm mở rộng để bạn gắn vào cron/job của riêng mình một cách hợp lệ
(chỉ ghi nội dung thuộc quyền của bạn).
"""
import argparse
import shutil
import subprocess
import sys
from pathlib import Path


def main() -> int:
    ap = argparse.ArgumentParser(description="Ghi livestream bằng ffmpeg")
    ap.add_argument("--url", required=True, help="URL luồng trực tiếp (.flv/.m3u8/RTMP...)")
    ap.add_argument("--output", default="storage/lives/live.mp4")
    ap.add_argument("--seconds", type=int, default=0, help="Giới hạn giây ghi (0 = tới khi live kết thúc)")
    args = ap.parse_args()

    if not shutil.which("ffmpeg"):
        print("Chưa thấy ffmpeg trong PATH. Hãy cài ffmpeg rồi thử lại.", file=sys.stderr)
        return 2

    out = Path(args.output)
    out.parent.mkdir(parents=True, exist_ok=True)
    cmd = ["ffmpeg", "-hide_banner", "-y", "-i", args.url]
    if args.seconds > 0:
        cmd += ["-t", str(args.seconds)]
    cmd += ["-c", "copy", str(out)]
    print("Đang ghi:", " ".join(cmd))
    return subprocess.call(cmd)


if __name__ == "__main__":
    raise SystemExit(main())
