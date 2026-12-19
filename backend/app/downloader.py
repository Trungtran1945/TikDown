# -*- coding: utf-8 -*-
"""Phân giải video/kênh bằng yt-dlp (công cụ công khai), không tải file tại đây.

Mọi hàm đều đồng bộ (blocking) — tầng API gọi qua asyncio.to_thread.
Lỗi được gói thành DownloadError với thông báo tiếng Việt thân thiện.
"""
import re
from urllib.parse import urlparse

import yt_dlp

from . import config

USER_AGENT = (
    "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 "
    "(KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36"
)


class DownloadError(Exception):
    pass


def detect_platform(url: str) -> str:
    host = (urlparse(url or "").hostname or "").lower()
    if "douyin" in host:
        return "douyin"
    if "tiktok" in host:
        return "tiktok"
    if "youtube" in host or "youtu.be" in host:
        return "youtube"
    if "facebook" in host or host == "fb.watch":
        return "facebook"
    if "instagram" in host:
        return "instagram"
    if "xiaohongshu" in host or "xhslink" in host or "rednote" in host:
        return "xiaohongshu"
    if host in ("x.com", "twitter.com") or "twitter" in host:
        return "x"
    return "other"


PLATFORM_NAMES = {
    "douyin": "Douyin", "tiktok": "TikTok", "youtube": "YouTube",
    "facebook": "Facebook", "instagram": "Instagram", "x": "X (Twitter)",
    "xiaohongshu": "Xiaohongshu", "other": "Khác",
}


def username_from_url(url: str) -> str:
    m = re.search(r"/@([\w.\-]+)", url or "")
    if m:
        return m.group(1)
    m = re.search(r"/(?:user|channel|c)/([\w.\-]+)", url or "")
    if m:
        return m.group(1)
    return ""


def _opts(extra: dict | None = None) -> dict:
    opts = {
        "quiet": True,
        "no_warnings": True,
        "noplaylist": True,
        "skip_download": True,
        "socket_timeout": 20,
        "retries": 2,
        "http_headers": {"User-Agent": USER_AGENT},
    }
    if config.YTDLP_COOKIES_FILE:
        opts["cookiefile"] = config.YTDLP_COOKIES_FILE
    if extra:
        opts.update(extra)
    return opts


def _norm_format(f: dict) -> dict:
    return {
        "format_id": str(f.get("format_id") or ""),
        "ext": f.get("ext") or "",
        "width": f.get("width") or 0,
        "height": f.get("height") or 0,
        "fps": f.get("fps") or 0,
        "filesize": f.get("filesize") or f.get("filesize_approx") or 0,
        "vcodec": f.get("vcodec") or "none",
        "acodec": f.get("acodec") or "none",
        "abr": f.get("abr") or 0,
        "tbr": f.get("tbr") or 0,
        "format_note": f.get("format_note") or "",
        "note": f.get("note") or "",
        "url": f.get("url") or "",
        "has_watermark": "watermark" in ((f.get("format_note") or "") + (f.get("note") or "")).lower(),
        "kind": "combined" if (f.get("vcodec") not in (None, "none")
                               and f.get("acodec") not in (None, "none"))
                else "video_only" if f.get("vcodec") not in (None, "none") else "audio_only",
    }


def _split_formats(formats: list[dict]) -> tuple[list[dict], list[dict]]:
    video, audio = [], []
    seen = set()
    for raw in formats:
        f = _norm_format(raw)
        if not f["url"] or f["format_id"] in seen:
            continue
        seen.add(f["format_id"])
        has_v = f["vcodec"] not in (None, "none")
        has_a = f["acodec"] not in (None, "none")
        if has_v:
            video.append(f)
        elif has_a:
            audio.append(f)
    # Video: bản gộp sẵn tiếng lên trước, rồi không watermark, độ phân giải cao.
    kind_rank = {"combined": 0, "video_only": 1}
    video.sort(key=lambda x: (kind_rank.get(x.get("kind"), 2), x["has_watermark"],
                              -(x["height"] or 0), -(x["tbr"] or 0)))
    audio.sort(key=lambda x: -(x["abr"] or x["tbr"] or 0))
    return video[:8], audio[:4]


def _first_entry(info: dict):
    entries = info.get("entries")
    if not entries:
        return None
    for e in entries:
        if e:
            return e
    return None


def _entry_url(entry: dict, platform: str) -> str:
    url = entry.get("webpage_url") or entry.get("url") or ""
    if url and not str(url).startswith("http") and platform == "youtube" and entry.get("id"):
        url = f"https://www.youtube.com/watch?v={entry['id']}"
    return str(url)


def _base_info(info: dict, url: str) -> dict:
    platform = detect_platform(info.get("webpage_url") or url)
    return {
        "id": str(info.get("id") or ""),
        "title": info.get("title") or "(Không có tiêu đề)",
        "uploader": info.get("uploader") or info.get("channel") or info.get("creator") or "",
        "uploader_id": info.get("uploader_id") or info.get("channel_id") or "",
        "duration": info.get("duration") or 0,
        "thumbnail": info.get("thumbnail") or "",
        "view_count": info.get("view_count") or 0,
        "like_count": info.get("like_count") or 0,
        "comment_count": info.get("comment_count") or 0,
        "upload_date": info.get("upload_date") or "",
        "description": (info.get("description") or "")[:500],
        "webpage_url": info.get("webpage_url") or url,
        "extractor": info.get("extractor") or "",
        "platform": platform,
        "platform_name": PLATFORM_NAMES.get(platform, "Khác"),
        "is_live": bool(info.get("is_live")) or info.get("live_status") == "is_live",
        "live_status": info.get("live_status") or "",
    }


def parse_video(url: str) -> dict:
    """Phân giải một link video đơn lẻ -> thông tin + danh sách định dạng tải."""
    url = (url or "").strip()
    if not url:
        raise DownloadError("Vui lòng dán link video trước.")
    if not url.startswith("http"):
        raise DownloadError("Link chưa hợp lệ (phải bắt đầu bằng http:// hoặc https://).")
    try:
        with yt_dlp.YoutubeDL(_opts()) as ydl:
            info = ydl.extract_info(url, download=False)
    except yt_dlp.utils.DownloadError as exc:
        raise DownloadError(_friendly_error(str(exc))) from exc
    except Exception as exc:  # mạng, extractor, timeout...
        raise DownloadError(f"Không phân giải được liên kết: {exc}") from exc

    if not info:
        raise DownloadError("Không đọc được thông tin video từ liên kết này.")
    entry = _first_entry(info)
    if entry is not None and "formats" not in info:
        # Link kênh/playlist: lấy video đầu tiên bằng lượt trích xuất đầy đủ.
        open_url = _entry_url(entry, detect_platform(url))
        if not open_url:
            raise DownloadError("Liên kết này không phải một video đơn lẻ.")
        return parse_video(open_url)

    result = _base_info(info, url)
    videos, audios = _split_formats(info.get("formats") or [])
    if not videos and not audios and info.get("url"):
        videos = [{
            "format_id": "best", "ext": info.get("ext") or "mp4", "width": 0, "height": 0,
            "fps": 0, "filesize": 0, "vcodec": "avc", "acodec": "aac", "abr": 0, "tbr": 0,
            "format_note": "", "note": "", "url": info["url"], "has_watermark": False,
            "kind": "combined",
        }]
    result["video_formats"] = videos
    result["audio_formats"] = audios
    return result


def extract_channel(url: str, limit: int = 30) -> dict:
    """Lấy danh sách video mới nhất của một kênh (dạng phẳng, nhanh)."""
    url = (url or "").strip()
    if not url.startswith("http"):
        raise DownloadError("URL kênh chưa hợp lệ.")
    platform = detect_platform(url)
    try:
        with yt_dlp.YoutubeDL(_opts({
            "noplaylist": False, "flat_playlist": True,
            "playlistend": limit, "extract_flat": "in_playlist",
        })) as ydl:
            info = ydl.extract_info(url, download=False)
    except yt_dlp.utils.DownloadError as exc:
        raise DownloadError(_friendly_error(str(exc))) from exc
    except Exception as exc:
        raise DownloadError(f"Không đọc được kênh: {exc}") from exc

    if not info:
        raise DownloadError("Không đọc được thông tin kênh từ liên kết này.")

    entries = []
    for e in (info.get("entries") or []):
        if not e:
            continue
        src = _entry_url(e, platform)
        if not src:
            continue
        entries.append({
            "source_url": src,
            "title": e.get("title") or "(Không có tiêu đề)",
            "thumbnail": e.get("thumbnail") or "",
            "uploader": e.get("uploader") or e.get("channel") or "",
            "duration": e.get("duration") or 0,
            "view_count": e.get("view_count") or 0,
            "is_live": bool(e.get("is_live")) or e.get("live_status") in ("is_live", "was_live"),
            "live_status": e.get("live_status") or "",
            "published_at": str(e.get("upload_date") or e.get("timestamp") or ""),
        })

    avatar = info.get("avatar") or info.get("channel_favicon") or ""
    if not avatar and info.get("thumbnails"):
        avatar = info["thumbnails"][-1].get("url") or ""
    return {
        "title": info.get("title") or info.get("channel") or info.get("uploader") or "",
        "username": (info.get("uploader_id") or info.get("channel_id")
                     or username_from_url(url) or ""),
        "avatar": avatar,
        "description": (info.get("description") or "")[:500],
        "platform": platform,
        "entries": entries,
    }


_DIRECT_STREAM_RE = re.compile(
    r"\.(m3u8|m3u|flv|mp4|mpd|ts|m4s|f4v|webm|mkv|mov)(\?|#|$)", re.IGNORECASE)


def is_direct_stream(url: str) -> bool:
    """URL đã là luồng media mà ffmpeg đọc được trực tiếp hay chưa."""
    return bool(_DIRECT_STREAM_RE.search(url or "")) or \
        urlparse(url or "").scheme in ("rtmp", "rtmps")


def resolve_stream(url: str) -> dict:
    """Biến link trang live/video (YouTube, TikTok...) thành luồng media thật.

    Trả {"stream_url", "title", "is_live", "page_url", "platform"}.
    Nếu URL đã là luồng trực tiếp thì giữ nguyên, không gọi mạng.
    """
    url = (url or "").strip()
    if not url:
        raise DownloadError("Vui lòng nhập link trang live hoặc link luồng trực tiếp.")
    platform = detect_platform(url)
    if is_direct_stream(url):
        parsed = urlparse(url)
        if parsed.scheme not in ("http", "https", "rtmp", "rtmps") or not parsed.hostname:
            raise DownloadError("Link luồng trực tiếp chưa hợp lệ (cần http/https/rtmp).")
        return {"stream_url": url, "title": "", "is_live": None,
                "page_url": url, "platform": platform}
    if not url.startswith("http"):
        raise DownloadError("Link chưa hợp lệ (phải bắt đầu bằng http:// hoặc https://).")
    try:
        with yt_dlp.YoutubeDL(_opts()) as ydl:
            info = ydl.extract_info(url, download=False)
    except yt_dlp.utils.DownloadError as exc:
        raise DownloadError(_friendly_error(str(exc))) from exc
    except Exception as exc:
        raise DownloadError(f"Không phân giải được trang live: {exc}") from exc
    if not info:
        raise DownloadError("Không đọc được thông tin từ liên kết này.")
    entry = _first_entry(info)
    if entry is not None and "formats" not in info:
        nested = _entry_url(entry, platform)
        if not nested:
            raise DownloadError("Liên kết này không phải một video/buổi live đơn lẻ.")
        # Link kênh/playlist: phân giải tiếp video đầu tiên thành luồng thật.
        resolved = resolve_stream(nested)
        resolved["page_url"] = nested
        return resolved
    stream = info.get("url") or ""
    if not stream:
        formats = info.get("formats") or []
        # Ưu tiên HLS (dùng được cho live), rồi định dạng tốt nhất có URL.
        hls = [f for f in formats if f.get("url")
               and str(f.get("protocol") or "").startswith(("m3u8", "http_dash_segments", "https"))]
        hls_live = [f for f in hls if str(f.get("protocol") or "").startswith("m3u8")]
        picked = (hls_live or hls or formats)
        if picked:
            stream = picked[-1].get("url") or ""
    if not stream:
        raise DownloadError(
            "Không lấy được luồng trực tiếp từ trang này. Hãy thử lại khi buổi live đang phát, "
            "hoặc dán trực tiếp link .m3u8/.flv nếu bạn có.")
    return {
        "stream_url": stream,
        "title": info.get("title") or "",
        "is_live": bool(info.get("is_live")) or info.get("live_status") == "is_live",
        "page_url": info.get("webpage_url") or url,
        "platform": platform,
    }


def _friendly_error(msg: str) -> str:
    low = msg.lower()
    if "private" in low or "login required" in low or "cookies" in low:
        return ("Video này cần đăng nhập/cookie. Hãy đặt YTDLP_COOKIES_FILE trỏ tới file "
                "cookies của chính bạn (xem README) hoặc thử link công khai khác.")
    if "unsupported url" in low:
        return "Nền tảng của liên kết này chưa được hỗ trợ. Hãy thử link TikTok, Douyin, YouTube, Facebook, Instagram hoặc X."
    if "timed out" in low or "timeout" in low:
        return "Máy chủ nguồn phản hồi quá lâu. Vui lòng thử lại sau ít phút."
    if "sign in to confirm" in low or "bot" in low:
        return "Nguồn đang yêu cầu xác minh tự động. Hãy cấu hình YTDLP_COOKIES_FILE bằng cookies của chính bạn rồi thử lại."
    return "Không tải được video từ liên kết này (có thể link sai, video bị xóa hoặc bị nền tảng chặn)."
