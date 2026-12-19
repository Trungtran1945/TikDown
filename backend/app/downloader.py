# -*- coding: utf-8 -*-
"""Phân giải video/kênh bằng yt-dlp (công cụ công khai), không tải file tại đây.

Mọi hàm đều đồng bộ (blocking) — tầng API gọi qua asyncio.to_thread.
Lỗi được gói thành DownloadError với thông báo tiếng Việt thân thiện.
"""
import json
import re
import shutil
import subprocess
from urllib.parse import urlparse

import httpx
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
    if platform == "douyin":
        # Link phòng live/kênh Douyin: yt-dlp không hỗ trợ, dùng API web của Douyin.
        sec_uid, web_rid = _douyin_ids(url)
        if sec_uid or web_rid:
            found = _find_douyin_live(url)
            if not found:
                raise DownloadError("Kênh Douyin này hiện chưa có live. Khi họ bắt đầu phát, hãy thử lại.")
            return {"stream_url": found["stream_url"], "title": found.get("title") or "",
                    "is_live": True, "page_url": found["page_url"], "platform": platform}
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


def _live_candidates(channel_url: str) -> list[str]:
    """URL trang live ứng viên suy ra từ URL kênh (YouTube/TikTok, Douyin khi đã là link phòng live)."""
    url = (channel_url or "").strip()
    if not url.startswith("http"):
        return []
    parsed = urlparse(url)
    path = parsed.path.rstrip("/")
    platform = detect_platform(url)
    if platform == "youtube":
        for suffix in ("/videos", "/streams", "/shorts", "/playlists"):
            if path.endswith(suffix):
                path = path[: -len(suffix)]
                break
        if path.endswith("/live"):
            return [url]
        return [f"https://{parsed.netloc}{path}/live"]
    if platform == "tiktok":
        m = re.match(r"/@[\w.\-]+", path)
        if not m:
            return []
        return [f"https://{parsed.netloc}{m.group(0)}/live"]
    return []


def _douyin_cookie_header(harvest_url: str = "") -> str:
    """Header Cookie Douyin từ file đã thu; thiếu thì thử thu lại bằng Edge (máy dev local)."""
    path = config.DOUYIN_COOKIES_FILE

    def load() -> str:
        try:
            items = json.loads(path.read_text(encoding="utf-8"))
        except Exception:
            return ""
        return "; ".join(
            f"{c.get('name')}={c.get('value')}" for c in items
            if c.get("name") and c.get("value") is not None
            and "douyin" in str(c.get("domain") or ""))

    header = load() if path.is_file() else ""
    if not header and config.DOUYIN_AUTO_HARVEST:
        script = config.BASE_DIR.parent / "frontend" / "e2e" / "harvest-douyin-cookies.mjs"
        node = shutil.which("node")
        if node and script.is_file():
            try:
                subprocess.run([node, str(script), harvest_url or "https://www.douyin.com/"],
                               cwd=str(script.parent.parent), timeout=180, capture_output=True)
            except Exception:
                pass
            header = load()
    return header


def _douyin_ids(url: str):
    """(sec_uid, room_id) suy từ URL Douyin; link rút gọn v.douyin.com thì theo redirect."""
    parsed = urlparse(url or "")
    host = parsed.hostname or ""
    if "live.douyin.com" in host:
        m = re.search(r"/(\d+)", parsed.path)
        return None, (m.group(1) if m else None)
    m = re.search(r"/user/([\w\-]+)", parsed.path)
    if m:
        return m.group(1), None
    if "v.douyin.com" in host:
        try:
            r = httpx.get(url, headers={"User-Agent": USER_AGENT}, timeout=20, follow_redirects=True)
            return _douyin_ids(str(r.url))
        except Exception:
            pass
    return None, None


def _douyin_room_data(user: dict) -> dict:
    """Trường room_data (chuỗi JSON) trong profile API: thông tin phòng khi đang live."""
    raw = user.get("room_data") or {}
    if isinstance(raw, str):
        try:
            raw = json.loads(raw)
        except ValueError:
            raw = {}
    return raw if isinstance(raw, dict) else {}


def _douyin_live_from_profile(user: dict) -> dict | None:
    """Phòng đang live lấy từ profile API (room_data đã chứa sẵn link stream)."""
    if str(user.get("live_status") or 0) != "1":
        return None
    room = _douyin_room_data(user)
    if str(room.get("status") or "") != "2":
        return None
    stream = _pick_room_stream(room.get("stream_url") or {})
    if not stream:
        return None
    return {"web_rid": str((room.get("owner") or {}).get("web_rid") or ""),
            "title": user.get("nickname") or "", "stream_url": stream}


def _pick_room_stream(stream: dict) -> str:
    hls = stream.get("hls_pull_url_map") or {}
    for quality in ("FULL_HD1", "HD1", "HD", "SD2", "SD1"):
        if hls.get(quality):
            return hls[quality]
    if hls:
        return next(iter(hls.values()))
    if stream.get("hls_pull_url"):
        return stream["hls_pull_url"]
    flv = stream.get("flv_pull_url_map") or stream.get("flv_pull_url") or {}
    for quality in ("FULL_HD1", "HD1", "SD2", "SD1"):
        if flv.get(quality):
            return flv[quality]
    if flv:
        return next(iter(flv.values()))
    return stream.get("rtmp_pull_url") or ""


def _douyin_get_json(url: str, params: dict, cookie: str, referer: str) -> dict:
    try:
        r = httpx.get(url, params=params, timeout=20, follow_redirects=True,
                      headers={"User-Agent": USER_AGENT, "Cookie": cookie, "Referer": referer})
        return r.json()
    except Exception:
        return {}


def _douyin_enter(web_rid: str, cookie: str) -> dict | None:
    """Vào phòng live theo mã phòng trên URL (web_rid) để lấy link stream."""
    data = _douyin_get_json(
        "https://live.douyin.com/webcast/room/web/enter/",
        {"aid": "6383", "web_rid": web_rid, "live_id": "1", "device_platform": "web",
         "language": "zh-CN", "cookie_enabled": "true", "screen_width": "1920",
         "screen_height": "1080", "browser_language": "zh-CN", "browser_platform": "Win32",
         "browser_name": "Chrome", "browser_version": "140.0.0.0",
         "os_name": "Windows", "os_version": "10", "channel": "channel_pc_web",
         "device_id": "0"},
        cookie, f"https://live.douyin.com/{web_rid}")
    rooms = (data.get("data") or {}).get("data") or []
    room = rooms[0] if rooms else {}
    if not room or str(room.get("status") or "") != "2":
        return None
    return {"web_rid": web_rid, "title": room.get("title") or "",
            "stream_url": _pick_room_stream(room.get("stream_url") or {})}


def _find_douyin_live(channel_url: str) -> dict | None:
    """Tự kiểm tra Douyin: link phòng live dùng enter API; link kênh dùng profile API."""
    sec_uid, web_rid = _douyin_ids(channel_url)
    cookie = _douyin_cookie_header(channel_url)
    if not cookie:
        raise DownloadError(
            "Chưa có cookie Douyin để tự kiểm tra live. Hãy chạy một lần lệnh "
            "`cd frontend; node e2e/harvest-douyin-cookies.mjs` (cần Edge, trên máy dev) "
            "rồi thử lại, hoặc nhập trực tiếp link live.douyin.com/... vào ô link.")
    if web_rid:
        info = _douyin_enter(web_rid, cookie)
        return {"page_url": f"https://live.douyin.com/{web_rid}", **info} if info else None
    if not sec_uid:
        raise DownloadError(
            "Không suy ra được kênh Douyin từ URL này. Hãy nhập trực tiếp link "
            "live.douyin.com/... hoặc link kênh www.douyin.com/user/...")
    data = _douyin_get_json(
        "https://www.douyin.com/aweme/v1/web/user/profile/other/",
        {"device_platform": "webapp", "aid": "6383", "channel": "channel_pc_web",
         "publish_video_strategy_type": "2", "source": "channel_pc_web",
         "sec_user_id": sec_uid},
        cookie, f"https://www.douyin.com/user/{sec_uid}")
    user = data.get("user") or (data.get("data") or {}).get("user") or {}
    if not user:
        raise DownloadError(
            "Cookie Douyin đã hết hạn hoặc bị chặn. Hãy thu lại cookie: "
            "`cd frontend; node e2e/harvest-douyin-cookies.mjs` rồi thử lại, "
            "hoặc nhập trực tiếp link live.douyin.com/... vào ô link.")
    info = _douyin_live_from_profile(user)
    if info is None:
        return None
    page_url = (f"https://live.douyin.com/{info['web_rid']}"
                if info.get("web_rid") else channel_url)
    return {"page_url": page_url, **info}


def find_live_page(channel_url: str) -> dict | None:
    """Kênh có đang live không? Trả {"page_url", "title"} nếu có, None nếu chắc chắn chưa live.

    Ném DownloadError khi không kiểm tra được (lỗi mạng/bị chặn/nền tảng chưa hỗ trợ)
    để phân biệt rõ với "chưa live" — người dùng sẽ nhập URL buổi live thủ công."""
    platform = detect_platform(channel_url)
    if platform == "douyin":
        return _find_douyin_live(channel_url)
    candidates = _live_candidates(channel_url)
    if not candidates:
        if platform in ("youtube", "tiktok"):
            raise DownloadError("Không suy ra được trang live từ URL kênh này. Hãy nhập trực tiếp link buổi live vào ô link.")
        raise DownloadError(
            f"Chưa hỗ trợ tự kiểm tra live cho kênh {PLATFORM_NAMES.get(platform, platform)}. "
            "Hãy nhập trực tiếp link buổi live vào ô link.")
    for cand in candidates:
        try:
            with yt_dlp.YoutubeDL(_opts()) as ydl:
                info = ydl.extract_info(cand, download=False)
        except yt_dlp.utils.DownloadError as exc:
            # yt-dlp bao "The channel is not currently live" khi kênh chưa phát.
            if "not currently live" in str(exc).lower():
                continue
            raise DownloadError(_friendly_error(str(exc))) from exc
        except Exception as exc:
            raise DownloadError(f"Không kiểm tra được live: {exc}") from exc
        if not info:
            continue
        entry = _first_entry(info)
        target = entry if entry is not None and "formats" not in info else info
        if bool(target.get("is_live")) or target.get("live_status") == "is_live":
            return {"page_url": target.get("webpage_url") or cand,
                    "title": target.get("title") or ""}
    return None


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
