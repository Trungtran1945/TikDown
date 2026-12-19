import { useCallback, useEffect, useRef, useState } from "react";
import type { FormEvent } from "react";
import { Link, useParams } from "react-router-dom";
import {
  ArrowLeft, Download, ExternalLink, Loader2, MonitorPlay, Plus, RefreshCcw,
  Scissors, Search, Square, Trash2, X,
} from "lucide-react";
import { api, downloadLiveTrim, liveDownloadUrl, liveStreamUrl } from "../lib/api";
import type { Channel, LiveItem, VideoItem } from "../lib/api";
import { useAuth } from "../lib/auth";
import { btnGhost, btnPrimary, EmptyState, inputCls, Spinner, StatusBadge, useToast } from "../components/ui";
import { Avatar, VideoCard } from "../components/VideoCard";
import { formatDate } from "../lib/format";

function Toggle({ label, checked, disabled, onChange }: {
  label: string; checked: boolean; disabled?: boolean; onChange: (v: boolean) => void;
}) {
  return (
    <label className={`flex items-center gap-2 text-sm ${disabled ? "opacity-50" : "cursor-pointer"}`}>
      <button
        type="button" role="switch" aria-checked={checked} aria-label={label} disabled={disabled}
        onClick={() => onChange(!checked)}
        className={`relative h-6 w-11 shrink-0 rounded-full transition ${checked ? "bg-emerald-500" : "bg-slate-300 dark:bg-slate-600"}`}
      >
        <span className={`absolute top-0.5 h-5 w-5 rounded-full bg-white shadow transition-all ${checked ? "left-[22px]" : "left-0.5"}`} />
      </button>
      <span className="text-slate-700 dark:text-slate-200">{label}</span>
    </label>
  );
}

export function RecordLiveForm({ channels, presetChannelId, onStarted }: {
  channels?: Channel[]; presetChannelId?: number;
  onStarted?: (live: LiveItem) => void;
}) {
  const toast = useToast();
  const [title, setTitle] = useState("");
  const [streamUrl, setStreamUrl] = useState("");
  const [channelId, setChannelId] = useState<string>(
    presetChannelId ? String(presetChannelId) : "");
  const [busy, setBusy] = useState(false);
  const autoCheck = !streamUrl.trim() && Boolean(channelId);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (!streamUrl.trim() && !channelId) {
      toast("Hãy nhập link buổi live hoặc chọn kênh để tự kiểm tra live.", "error");
      return;
    }
    setBusy(true);
    try {
      const created = await api.post<LiveItem>("/api/lives/record", {
        channel_id: channelId ? Number(channelId) : null,
        title: title.trim(), stream_url: streamUrl.trim(),
      });
      toast("Đã bắt đầu ghi livestream bằng ffmpeg. Bấm “Dừng ghi” khi buổi live kết thúc để hoàn tất file.", "success");
      setTitle("");
      setStreamUrl("");
      onStarted?.(created);
    } catch (err) {
      toast(err instanceof Error ? err.message : "Không bắt đầu ghi được. Kiểm tra lại link luồng trực tiếp.", "error");
    } finally {
      setBusy(false);
    }
  };

  return (
    <form onSubmit={submit} className="animate-fadeIn grid gap-3 rounded-2xl bg-white p-5 shadow md:grid-cols-[1fr_1.4fr_auto] dark:bg-slate-800">
      <div>
        <label htmlFor="rec-title" className="mb-1.5 block text-sm font-medium text-slate-700 dark:text-slate-200">Tiêu đề buổi live</label>
        <input id="rec-title" value={title} onChange={(e) => setTitle(e.target.value)}
          placeholder="Ví dụ: Live tối nay của kênh" className={inputCls} />
      </div>
      <div>
        <label htmlFor="rec-url" className="mb-1.5 block text-sm font-medium text-slate-700 dark:text-slate-200">
          Link trang live (YouTube/TikTok/Douyin...) hoặc luồng trực tiếp (.m3u8 / .flv / RTMP);
          để trống để tự kiểm tra kênh đã chọn có đang live
        </label>
        <input id="rec-url" value={streamUrl} onChange={(e) => setStreamUrl(e.target.value)}
          placeholder="https://www.youtube.com/watch?v=... hoặc https://.../stream.m3u8" className={inputCls} />
      </div>
      <div className="flex items-end gap-2">
        {channels && channels.length > 0 && !presetChannelId && (
          <div>
            <label htmlFor="rec-channel" className="mb-1.5 block text-sm font-medium text-slate-700 dark:text-slate-200">Kênh</label>
            <select id="rec-channel" value={channelId} onChange={(e) => setChannelId(e.target.value)}
              className="rounded-xl border-2 border-slate-200 bg-white px-3 py-2.5 outline-none focus:border-emerald-500 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100">
              <option value="">Không gắn kênh</option>
              {channels.map((c) => <option key={c.id} value={c.id}>{c.display_name}</option>)}
            </select>
          </div>
        )}
        <button type="submit" disabled={busy} className="inline-flex items-center gap-2 rounded-xl bg-red-600 px-5 py-2.5 font-semibold whitespace-nowrap text-white shadow transition hover:bg-red-700 disabled:opacity-60">
          {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Square className="h-4 w-4 fill-current" />}
          {busy ? (autoCheck ? "Đang kiểm tra live..." : "Đang khởi động...")
            : (autoCheck ? "Kiểm tra live & ghi ngay" : "Bắt đầu ghi live")}
        </button>
      </div>
      <p className="text-xs text-slate-400 md:col-span-3">
        Backend ghi file bằng ffmpeg về thư mục `backend/storage/lives/` trên máy này. Chỉ ghi nội dung thuộc quyền của bạn.
      </p>
    </form>
  );
}

/** Đọc mốc thời gian người dùng nhập: "90", "1:30" hoặc "1:02:03" → số giây. */
function parseClipTime(text: string): number | null {
  const t = text.trim();
  if (!t) return null;
  if (/^\d+(\.\d+)?$/.test(t)) return Number(t);
  const parts = t.split(":");
  if (parts.length < 2 || parts.length > 3 || parts.some((p) => !/^\d+$/.test(p))) return null;
  return parts.reduce((acc, p) => acc * 60 + Number(p), 0);
}

/** Số giây → "mm:ss" (hoặc "h:mm:ss" nếu từ 1 giờ). */
function formatClipTime(sec: number): string {
  const s = Math.max(0, Math.floor(sec));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const ss = String(s % 60).padStart(2, "0");
  return h > 0 ? `${h}:${String(m).padStart(2, "0")}:${ss}` : `${String(m).padStart(2, "0")}:${ss}`;
}

export function TrimLiveDialog({ live, onClose }: { live: LiveItem; onClose: () => void; }) {
  const toast = useToast();
  const videoRef = useRef<HTMLVideoElement>(null);
  const [duration, setDuration] = useState(0);
  const [nowSec, setNowSec] = useState(0);
  const [startText, setStartText] = useState("00:00");
  const [endText, setEndText] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const grabNow = (which: "start" | "end") => {
    const v = videoRef.current;
    if (!v) return;
    if (which === "start") setStartText(formatClipTime(v.currentTime));
    else setEndText(formatClipTime(v.currentTime));
  };

  const submit = async () => {
    const start = parseClipTime(startText);
    const end = parseClipTime(endText);
    if (start === null || end === null) {
      setError("Nhập điểm bắt đầu và kết thúc (giây hoặc phút:giây, ví dụ 1:30).");
      return;
    }
    if (end <= start) {
      setError("Điểm kết thúc phải sau điểm bắt đầu.");
      return;
    }
    if (duration > 0 && end > duration + 1) {
      setError(`Điểm kết thúc vượt quá thời lượng video (${formatClipTime(duration)}).`);
      return;
    }
    setError("");
    setBusy(true);
    try {
      await downloadLiveTrim(live.id, start, end);
      toast("Đã tải đoạn video đã cắt về máy.", "success");
      onClose();
    } catch (err) {
      toast(err instanceof Error ? err.message : "Cắt video thất bại.", "error");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="fixed inset-0 z-[100] flex items-center justify-center bg-black/60 p-4"
      role="dialog" aria-modal="true" aria-label="Cắt đoạn livestream" onClick={onClose}>
      <div className="max-h-[92vh] w-full max-w-2xl overflow-y-auto rounded-2xl bg-white p-5 shadow-xl dark:bg-slate-800"
        onClick={(e) => e.stopPropagation()}>
        <div className="mb-3 flex items-start justify-between gap-3">
          <div>
            <h3 className="text-lg font-bold text-slate-800 dark:text-slate-100">Cắt đoạn ghi live</h3>
            <p className="text-sm text-slate-500">
              {live.title || `Live #${live.id}`}
              {duration > 0 && <> · Thời lượng {formatClipTime(duration)}</>}
            </p>
          </div>
          <button type="button" onClick={onClose} disabled={busy} aria-label="Đóng"
            className="rounded-lg p-1.5 text-slate-400 transition hover:bg-slate-100 hover:text-slate-600 disabled:opacity-50 dark:hover:bg-slate-700 dark:hover:text-slate-200">
            <X className="h-5 w-5" />
          </button>
        </div>

        <video ref={videoRef} controls preload="metadata" src={liveStreamUrl(live.id)}
          className="max-h-[45vh] w-full rounded-xl bg-black"
          onLoadedMetadata={(e) => {
            const d = e.currentTarget.duration;
            if (Number.isFinite(d) && d > 0) {
              setDuration(d);
              setEndText((prev) => prev || formatClipTime(d));
            }
          }}
          onTimeUpdate={(e) => setNowSec(e.currentTarget.currentTime)} />
        <p className="mt-2 text-xs text-slate-400">
          Đang phát tại {formatClipTime(nowSec)} — tua tới đoạn ưng ý rồi bấm “Lấy mốc hiện tại”.
        </p>

        <div className="mt-4 grid gap-3 sm:grid-cols-2">
          <div>
            <label htmlFor="trim-start" className="mb-1.5 block text-sm font-medium text-slate-700 dark:text-slate-200">
              Điểm bắt đầu
            </label>
            <div className="flex gap-2">
              <input id="trim-start" value={startText} onChange={(e) => setStartText(e.target.value)}
                placeholder="Ví dụ 1:30" className={inputCls} />
              <button type="button" onClick={() => grabNow("start")}
                className="shrink-0 rounded-xl border-2 border-slate-200 px-3 text-sm font-medium text-slate-600 transition hover:bg-slate-100 dark:border-slate-600 dark:text-slate-300 dark:hover:bg-slate-700">
                Lấy mốc hiện tại
              </button>
            </div>
          </div>
          <div>
            <label htmlFor="trim-end" className="mb-1.5 block text-sm font-medium text-slate-700 dark:text-slate-200">
              Điểm kết thúc
            </label>
            <div className="flex gap-2">
              <input id="trim-end" value={endText} onChange={(e) => setEndText(e.target.value)}
                placeholder="Ví dụ 4:05" className={inputCls} />
              <button type="button" onClick={() => grabNow("end")}
                className="shrink-0 rounded-xl border-2 border-slate-200 px-3 text-sm font-medium text-slate-600 transition hover:bg-slate-100 dark:border-slate-600 dark:text-slate-300 dark:hover:bg-slate-700">
                Lấy mốc hiện tại
              </button>
            </div>
          </div>
        </div>

        {error && <p className="mt-3 text-sm text-red-500">{error}</p>}
        <p className="mt-3 text-xs text-slate-400">
          Backend cắt chính xác tới từng giây bằng cách mã hóa lại đoạn đã chọn, nên đoạn dài có thể mất ít phút trước khi tải về.
          Chỉ tải đoạn cần dùng thay vì cả file ghi dài.
        </p>

        <div className="mt-4 flex justify-end gap-2">
          <button type="button" onClick={onClose} disabled={busy}
            className="rounded-xl border-2 border-slate-200 px-4 py-2.5 text-sm font-semibold text-slate-600 transition hover:bg-slate-100 disabled:opacity-60 dark:border-slate-600 dark:text-slate-300 dark:hover:bg-slate-700">
            Hủy
          </button>
          <button type="button" onClick={() => void submit()} disabled={busy}
            className="inline-flex items-center gap-2 rounded-xl bg-emerald-500 px-4 py-2.5 text-sm font-semibold text-white shadow transition hover:bg-emerald-600 disabled:opacity-60">
            {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Scissors className="h-4 w-4" />}
            {busy ? "Đang cắt..." : "Cắt và tải xuống"}
          </button>
        </div>
      </div>
    </div>
  );
}

export function LiveActions({ live, onChanged }: {
  live: LiveItem; onChanged?: (live: LiveItem) => void;
}) {
  const toast = useToast();
  const [busyStop, setBusyStop] = useState(false);
  const [trimOpen, setTrimOpen] = useState(false);
  const recording = live.is_recording || live.status === "recording";

  const stop = async () => {
    setBusyStop(true);
    try {
      const updated = await api.post<LiveItem>(`/api/lives/${live.id}/stop`, {});
      toast("Đã dừng ghi. File livestream đã sẵn sàng để tải về.", "success");
      onChanged?.(updated);
    } catch (err) {
      toast(err instanceof Error ? err.message : "Dừng ghi thất bại.", "error");
    } finally {
      setBusyStop(false);
    }
  };

  return (
    <>
      {recording && (
        <button type="button" onClick={() => void stop()} disabled={busyStop}
          className="inline-flex items-center gap-1.5 rounded-lg bg-red-600 px-3 py-1.5 text-sm font-semibold text-white transition hover:bg-red-700 disabled:opacity-60">
          {busyStop ? <Loader2 className="h-4 w-4 animate-spin" /> : <Square className="h-4 w-4 fill-current" />}
          Dừng ghi
        </button>
      )}
      {live.has_file && !recording && (
        <>
          <a href={liveDownloadUrl(live.id)}
            className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-500 px-3 py-1.5 text-sm font-semibold text-white transition hover:bg-emerald-600">
            <Download className="h-4 w-4" /> Tải file đã ghi
          </a>
          <button type="button" onClick={() => setTrimOpen(true)}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 px-3 py-1.5 text-sm font-semibold text-slate-600 transition hover:bg-slate-100 dark:border-slate-600 dark:text-slate-300 dark:hover:bg-slate-700">
            <Scissors className="h-4 w-4" /> Cắt đoạn
          </button>
        </>
      )}
      {trimOpen && <TrimLiveDialog live={live} onClose={() => setTrimOpen(false)} />}
    </>
  );
}

export function ChannelsPage() {
  const { subscription, refresh } = useAuth();
  const toast = useToast();
  const [channels, setChannels] = useState<Channel[]>([]);
  const [loading, setLoading] = useState(true);
  const [url, setUrl] = useState("");
  const [name, setName] = useState("");
  const [autoVideo, setAutoVideo] = useState(true);
  const [autoLive, setAutoLive] = useState(true);
  const [busy, setBusy] = useState(false);
  const [syncingId, setSyncingId] = useState<number | null>(null);

  const load = useCallback(async () => {
    try {
      setChannels(await api.get<Channel[]>("/api/channels"));
    } catch (err) {
      toast(err instanceof Error ? err.message : "Không tải được danh sách kênh.", "error");
    } finally {
      setLoading(false);
    }
  }, [toast]);

  useEffect(() => {
    void load();
  }, [load]);

  const addChannel = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true);
    try {
      const ch = await api.post<Channel>("/api/channels", {
        url: url.trim(), display_name: name.trim(),
        auto_video: autoVideo, auto_live: autoLive,
      });
      setUrl("");
      setName("");
      setSyncingId(ch.id);
      try {
        const r = await api.post<{ fetched: number; new_videos: number; new_lives: number }>(
          `/api/channels/${ch.id}/sync`, {});
        toast(`Đã thêm kênh “${ch.display_name}” và đồng bộ ngay: lấy ${r.fetched} mục, thêm ${r.new_videos} video mới, ${r.new_lives} live.`, "success");
      } catch (syncErr) {
        toast(`Đã thêm kênh “${ch.display_name}”, nhưng đồng bộ tự động thất bại (${syncErr instanceof Error ? syncErr.message : "lỗi mạng/nền tảng"}). Bạn có thể bấm “Đồng bộ ngay” sau.`, "error");
      } finally {
        setSyncingId(null);
      }
      await load();
      await refresh();
    } catch (err) {
      toast(err instanceof Error ? err.message : "Không thêm được kênh.", "error");
    } finally {
      setBusy(false);
    }
  };

  const patch = async (ch: Channel, patchBody: { display_name?: string; auto_video?: boolean; auto_live?: boolean }) => {
    try {
      const updated = await api.patch<Channel>(`/api/channels/${ch.id}`, patchBody);
      setChannels((xs) => xs.map((x) => (x.id === ch.id ? updated : x)));
    } catch (err) {
      toast(err instanceof Error ? err.message : "Cập nhật kênh thất bại.", "error");
      void load();
    }
  };

  const sync = async (ch: Channel) => {
    setSyncingId(ch.id);
    try {
      const r = await api.post<{ fetched: number; new_videos: number; new_lives: number }>(
        `/api/channels/${ch.id}/sync`, {});
      toast(`Đồng bộ xong: lấy ${r.fetched} mục, thêm ${r.new_videos} video mới, ${r.new_lives} live.`, "success");
      await load();
    } catch (err) {
      toast(err instanceof Error ? err.message : "Đồng bộ thất bại.", "error");
    } finally {
      setSyncingId(null);
    }
  };

  const remove = async (ch: Channel) => {
    if (!window.confirm(`Xóa kênh “${ch.display_name}” và toàn bộ video/live đã sao lưu của kênh này?`)) return;
    try {
      await api.delete(`/api/channels/${ch.id}`);
      toast("Đã xóa kênh.", "success");
      setChannels((xs) => xs.filter((x) => x.id !== ch.id));
      await refresh();
    } catch (err) {
      toast(err instanceof Error ? err.message : "Xóa kênh thất bại.", "error");
    }
  };

  return (
    <div className="animate-fadeIn py-8">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-extrabold text-slate-800 dark:text-slate-100">Quản lý kênh</h1>
          <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
            Thêm kênh một lần — hệ thống tự đồng bộ video mới và ghi live khi kênh lên sóng.
          </p>
        </div>
        {subscription && (
          <p className="rounded-full bg-emerald-100 px-3 py-1 text-sm font-semibold text-emerald-700 dark:bg-emerald-950 dark:text-emerald-300">
            {subscription.unlimited
              ? `Chế độ local mở khóa: ${subscription.channels_used} kênh · không giới hạn kênh & dung lượng`
              : `Gói ${subscription.plan?.name ?? "Miễn phí"}: ${subscription.channels_used}/${subscription.max_channels} kênh · ${subscription.storage_gb} GB`}
          </p>
        )}
      </div>

      <form onSubmit={addChannel} className="mt-6 rounded-2xl bg-white p-5 shadow dark:bg-slate-800">
        <h2 className="flex items-center gap-2 font-bold text-slate-800 dark:text-slate-100">
          <Plus className="h-5 w-5 text-emerald-500" /> Thêm kênh mới
        </h2>
        <div className="mt-4 grid gap-3 md:grid-cols-[1.6fr_1fr]">
          <div>
            <label htmlFor="ch-url" className="mb-1.5 block text-sm font-medium text-slate-700 dark:text-slate-200">
              URL kênh (TikTok / Douyin / YouTube...)
            </label>
            <input id="ch-url" value={url} required onChange={(e) => setUrl(e.target.value)}
              placeholder="https://www.tiktok.com/@tenkenh hoặc https://www.douyin.com/user/..."
              className={inputCls} />
          </div>
          <div>
            <label htmlFor="ch-name" className="mb-1.5 block text-sm font-medium text-slate-700 dark:text-slate-200">
              Tên hiển thị <span className="text-slate-400">(tùy chọn)</span>
            </label>
            <input id="ch-name" value={name} onChange={(e) => setName(e.target.value)}
              placeholder="Sẽ tự lấy sau khi đồng bộ" className={inputCls} />
          </div>
        </div>
        <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap gap-5">
            <Toggle label="Tự động tải video mới" checked={autoVideo} onChange={setAutoVideo} />
            <Toggle label="Tự động ghi livestream" checked={autoLive} onChange={setAutoLive} />
          </div>
          <button type="submit" disabled={busy} className={btnPrimary}>
            {busy ? <Loader2 className="h-5 w-5 animate-spin" /> : <Plus className="h-5 w-5" />}
            Thêm kênh
          </button>
        </div>
        <p className="mt-3 text-xs text-slate-400">
          Chỉ thêm kênh của chính bạn hoặc kênh bạn được phép sao lưu. Sau khi thêm, bấm “Đồng bộ ngay” để lấy các video mới nhất.
        </p>
      </form>

      {loading ? (
        <Spinner label="Đang tải danh sách kênh..." />
      ) : channels.length === 0 ? (
        <div className="mt-6">
          <EmptyState title="Chưa có kênh nào trong tài khoản">
            Dán URL kênh vào ô phía trên để bắt đầu sao lưu tự động — bản local không giới hạn số kênh, thêm xong hệ thống tự đồng bộ ngay.
          </EmptyState>
        </div>
      ) : (
        <div className="mt-6 grid gap-5 md:grid-cols-2">
          {channels.map((ch) => (
            <article key={ch.id} className="rounded-2xl bg-white p-5 shadow dark:bg-slate-800">
              <div className="flex items-start gap-4">
                <Avatar name={ch.display_name} src={ch.avatar_url || undefined} />
                <div className="min-w-0 flex-1">
                  <Link to={`/channels/${ch.id}`} className="truncate font-bold text-slate-800 hover:text-emerald-600 dark:text-slate-100">
                    {ch.display_name}
                  </Link>
                  <p className="truncate text-sm text-slate-500 dark:text-slate-400">
                    {ch.username ? `@${ch.username} · ` : ""}{ch.platform_name}
                  </p>
                  <a href={ch.url} target="_blank" rel="noopener noreferrer"
                    className="mt-0.5 flex max-w-full items-center gap-1 truncate text-xs text-emerald-600 hover:underline dark:text-emerald-400">
                    <ExternalLink className="h-3.5 w-3.5 shrink-0" /> <span className="truncate">{ch.url}</span>
                  </a>
                </div>
              </div>
              <div className="mt-4 flex flex-wrap gap-4">
                <Toggle label="Tự động video" checked={ch.auto_video}
                  onChange={(v) => void patch(ch, { auto_video: v })} />
                <Toggle label="Tự động live" checked={ch.auto_live}
                  onChange={(v) => void patch(ch, { auto_live: v })} />
              </div>
              <p className="mt-3 text-xs text-slate-400">
                {ch.video_count} video · {ch.live_count} live
                {ch.last_synced_at ? ` · Đồng bộ lần cuối: ${formatDate(ch.last_synced_at)}` : " · Chưa đồng bộ"}
              </p>
              <div className="mt-4 flex flex-wrap gap-2">
                <button type="button" onClick={() => void sync(ch)} disabled={syncingId === ch.id} className={btnPrimary}>
                  {syncingId === ch.id ? <Loader2 className="h-4 w-4 animate-spin" /> : <RefreshCcw className="h-4 w-4" />}
                  Đồng bộ ngay
                </button>
                <Link to={`/channels/${ch.id}`} className={btnGhost}>Chi tiết &amp; thư viện</Link>
                <button type="button" onClick={() => void remove(ch)} aria-label={`Xóa kênh ${ch.display_name}`}
                  className="inline-flex items-center gap-1.5 rounded-xl px-3 py-2.5 font-medium text-red-600 transition hover:bg-red-50 dark:hover:bg-red-950/40">
                  <Trash2 className="h-4 w-4" /> Xóa
                </button>
              </div>
            </article>
          ))}
        </div>
      )}
    </div>
  );
}

export function ChannelDetailPage() {
  const { id } = useParams();
  const toast = useToast();
  const [ch, setCh] = useState<Channel | null>(null);
  const [videos, setVideos] = useState<VideoItem[]>([]);
  const [lives, setLives] = useState<LiveItem[]>([]);
  const [tab, setTab] = useState<"videos" | "lives">("videos");
  const [loading, setLoading] = useState(true);
  const [syncing, setSyncing] = useState(false);
  const [liveForm, setLiveForm] = useState({ title: "", url: "" });
  const [addingLive, setAddingLive] = useState(false);
  const [showLiveForm, setShowLiveForm] = useState(false);
  const [showRecordForm, setShowRecordForm] = useState(false);

  const load = useCallback(async () => {
    if (!id) return;
    try {
      const [channel, vids, lvs] = await Promise.all([
        api.get<Channel>(`/api/channels/${id}`),
        api.get<{ items: VideoItem[] }>(`/api/videos?channel_id=${id}&per_page=100`),
        api.get<LiveItem[]>(`/api/lives?channel_id=${id}`),
      ]);
      setCh(channel);
      setVideos(vids.items);
      setLives(lvs);
    } catch (err) {
      toast(err instanceof Error ? err.message : "Không tải được kênh.", "error");
    } finally {
      setLoading(false);
    }
  }, [id, toast]);

  useEffect(() => {
    void load();
  }, [load]);

  if (loading) return <Spinner label="Đang tải kênh..." />;
  if (!ch) {
    return (
      <div className="py-10">
        <EmptyState title="Không tìm thấy kênh này">Kênh có thể đã bị xóa hoặc bạn không có quyền xem.</EmptyState>
      </div>
    );
  }

  const sync = async () => {
    setSyncing(true);
    try {
      const r = await api.post<{ fetched: number; new_videos: number; new_lives: number }>(
        `/api/channels/${ch.id}/sync`, {});
      toast(`Đồng bộ xong: lấy ${r.fetched} mục, thêm ${r.new_videos} video mới, ${r.new_lives} live.`, "success");
      await load();
    } catch (err) {
      toast(err instanceof Error ? err.message : "Đồng bộ thất bại.", "error");
    } finally {
      setSyncing(false);
    }
  };

  const patch = async (body: { auto_video?: boolean; auto_live?: boolean; display_name?: string }) => {
    try {
      setCh(await api.patch<Channel>(`/api/channels/${ch.id}`, body));
    } catch (err) {
      toast(err instanceof Error ? err.message : "Cập nhật thất bại.", "error");
    }
  };

  const addLive = async (e: FormEvent) => {
    e.preventDefault();
    setAddingLive(true);
    try {
      const created = await api.post<LiveItem>("/api/lives", {
        channel_id: ch.id, title: liveForm.title.trim(),
        stream_url: liveForm.url.trim(), status: "ended",
      });
      setLives((xs) => [created, ...xs]);
      setLiveForm({ title: "", url: "" });
      setShowLiveForm(false);
      toast("Đã thêm bản ghi buổi live.", "success");
    } catch (err) {
      toast(err instanceof Error ? err.message : "Thêm bản ghi thất bại.", "error");
    } finally {
      setAddingLive(false);
    }
  };

  const deleteLive = async (liveId: number) => {
    if (!window.confirm("Xóa bản ghi live này khỏi thư viện?")) return;
    try {
      await api.delete(`/api/lives/${liveId}`);
      setLives((xs) => xs.filter((x) => x.id !== liveId));
      toast("Đã xóa bản ghi live.", "success");
    } catch (err) {
      toast(err instanceof Error ? err.message : "Xóa thất bại.", "error");
    }
  };

  return (
    <div className="animate-fadeIn py-8">
      <Link to="/channels" className="inline-flex items-center gap-1.5 text-sm font-medium text-slate-500 hover:text-emerald-600 dark:text-slate-400">
        <ArrowLeft className="h-4 w-4" /> Quay lại danh sách kênh
      </Link>

      <div className="mt-4 rounded-2xl bg-white p-6 shadow dark:bg-slate-800">
        <div className="flex flex-wrap items-start gap-4">
          <Avatar name={ch.display_name} src={ch.avatar_url || undefined} size="lg" />
          <div className="min-w-0 flex-1">
            <h1 className="truncate text-xl font-extrabold text-slate-800 dark:text-slate-100">{ch.display_name}</h1>
            <p className="text-sm text-slate-500 dark:text-slate-400">
              {ch.username ? `@${ch.username} · ` : ""}{ch.platform_name}
              {ch.last_synced_at ? ` · Đồng bộ lần cuối ${formatDate(ch.last_synced_at)}` : ""}
            </p>
            <a href={ch.url} target="_blank" rel="noopener noreferrer" className="mt-1 flex max-w-xl items-center gap-1 truncate text-sm text-emerald-600 hover:underline dark:text-emerald-400">
              <ExternalLink className="h-4 w-4 shrink-0" /> <span className="truncate">{ch.url}</span>
            </a>
            {ch.description && <p className="mt-2 line-clamp-2 text-sm text-slate-600 dark:text-slate-300">{ch.description}</p>}
          </div>
          <button type="button" onClick={() => void sync()} disabled={syncing} className={btnPrimary}>
            {syncing ? <Loader2 className="h-4 w-4 animate-spin" /> : <RefreshCcw className="h-4 w-4" />}
            Đồng bộ ngay
          </button>
        </div>
        <div className="mt-5 flex flex-wrap gap-6 border-t border-slate-100 pt-4 dark:border-slate-700">
          <Toggle label="Tự động tải video mới" checked={ch.auto_video} onChange={(v) => void patch({ auto_video: v })} />
          <Toggle label="Tự động ghi livestream" checked={ch.auto_live} onChange={(v) => void patch({ auto_live: v })} />
          <span className="text-sm text-slate-500 dark:text-slate-400">{ch.video_count} video · {ch.live_count} live đã lưu</span>
        </div>
      </div>

      <div className="mt-6 flex gap-2" role="tablist" aria-label="Thư viện của kênh">
        <button type="button" role="tab" aria-selected={tab === "videos"} onClick={() => setTab("videos")}
          className={`rounded-xl px-4 py-2.5 font-semibold transition ${tab === "videos" ? "bg-emerald-500 text-white shadow" : "bg-white text-slate-700 hover:bg-slate-50 dark:bg-slate-800 dark:text-slate-200"}`}>
          Video ({videos.length})
        </button>
        <button type="button" role="tab" aria-selected={tab === "lives"} onClick={() => setTab("lives")}
          className={`rounded-xl px-4 py-2.5 font-semibold transition ${tab === "lives" ? "bg-emerald-500 text-white shadow" : "bg-white text-slate-700 hover:bg-slate-50 dark:bg-slate-800 dark:text-slate-200"}`}>
          Livestream ({lives.length})
        </button>
      </div>

      {tab === "videos" ? (
        videos.length === 0 ? (
          <div className="mt-6">
            <EmptyState title="Chưa có video nào của kênh này">
              Bấm “Đồng bộ ngay” để hệ thống lấy danh sách video mới nhất của kênh.
            </EmptyState>
          </div>
        ) : (
          <div className="mt-6 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {videos.map((v) => (
              <VideoCard key={v.id} video={v} onDelete={(vid) => setVideos((xs) => xs.filter((x) => x.id !== vid))} />
            ))}
          </div>
        )
      ) : (
        <div className="mt-6">
          <div className="mb-4 flex flex-wrap justify-end gap-2">
            <button type="button" onClick={() => setShowRecordForm((v) => !v)}
              className="inline-flex items-center gap-2 rounded-xl bg-red-600 px-4 py-2.5 font-semibold text-white shadow transition hover:bg-red-700">
              <Square className="h-4 w-4 fill-current" /> Ghi live ngay
            </button>
            <button type="button" onClick={() => setShowLiveForm((v) => !v)} className={btnGhost}>
              <MonitorPlay className="h-4 w-4" /> Thêm bản ghi thủ công
            </button>
          </div>
          {showRecordForm && (
            <div className="mb-5">
              <RecordLiveForm presetChannelId={ch.id} onStarted={(lv) => {
                setLives((xs) => [lv, ...xs]);
                setShowRecordForm(false);
              }} />
            </div>
          )}
          {showLiveForm && (
            <form onSubmit={addLive} className="animate-fadeIn mb-5 grid gap-3 rounded-2xl bg-white p-5 shadow md:grid-cols-[1fr_1fr_auto] dark:bg-slate-800">
              <div>
                <label htmlFor="live-title" className="mb-1.5 block text-sm font-medium text-slate-700 dark:text-slate-200">Tiêu đề buổi live</label>
                <input id="live-title" required value={liveForm.title} onChange={(e) => setLiveForm((f) => ({ ...f, title: e.target.value }))} className={inputCls} placeholder="Ví dụ: Live bán hàng tối nay" />
              </div>
              <div>
                <label htmlFor="live-url" className="mb-1.5 block text-sm font-medium text-slate-700 dark:text-slate-200">Link buổi live (trên nền tảng gốc)</label>
                <input id="live-url" value={liveForm.url} onChange={(e) => setLiveForm((f) => ({ ...f, url: e.target.value }))} className={inputCls} placeholder="https://..." />
              </div>
              <button type="submit" disabled={addingLive} className={`${btnPrimary} self-end`}>
                {addingLive ? "Đang lưu..." : "Lưu bản ghi"}
              </button>
            </form>
          )}
          {lives.length === 0 ? (
            <EmptyState title="Chưa có buổi live nào được lưu">
              Khi kênh lên sóng và bật “Tự động ghi livestream”, các buổi live sẽ xuất hiện tại đây.
            </EmptyState>
          ) : (
            <ul className="space-y-3">
              {lives.map((lv) => (
                <li key={lv.id} className="flex flex-wrap items-center gap-3 rounded-2xl bg-white p-4 shadow dark:bg-slate-800">
                  <div className="min-w-0 flex-1">
                    <p className="truncate font-semibold text-slate-800 dark:text-slate-100">{lv.title || "(Buổi live không tên)"}</p>
                    <p className="text-xs text-slate-400">Lưu lúc {formatDate(lv.created_at)}{lv.started_at && lv.started_at !== "demo" ? ` · Phát: ${lv.started_at}` : ""}</p>
                  </div>
                  <StatusBadge status={lv.status} />
                  <LiveActions live={lv} onChanged={(updated) =>
                    setLives((xs) => xs.map((x) => (x.id === updated.id ? updated : x)))} />
                  {lv.stream_url && (
                    <a href={lv.stream_url} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 px-3 py-1.5 text-sm font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-600 dark:text-slate-200">
                      <ExternalLink className="h-4 w-4" /> Mở link gốc
                    </a>
                  )}
                  <button type="button" onClick={() => void deleteLive(lv.id)} aria-label="Xóa bản ghi live"
                    className="inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-sm font-medium text-red-600 hover:bg-red-50 dark:hover:bg-red-950/40">
                    <Trash2 className="h-4 w-4" /> Xóa
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
    </div>
  );
}

export function VideosPage() {
  const toast = useToast();
  const [items, setItems] = useState<VideoItem[]>([]);
  const [channels, setChannels] = useState<Channel[]>([]);
  const [loading, setLoading] = useState(true);
  const [q, setQ] = useState("");
  const [searchText, setSearchText] = useState("");
  const [channelFilter, setChannelFilter] = useState("");
  const [page, setPage] = useState(1);
  const [total, setTotal] = useState(0);
  const perPage = 24;

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams({ page: String(page), per_page: String(perPage) });
      if (q.trim()) params.set("q", q.trim());
      if (channelFilter) params.set("channel_id", channelFilter);
      const data = await api.get<{ items: VideoItem[]; total: number }>(`/api/videos?${params.toString()}`);
      setItems(data.items);
      setTotal(data.total);
    } catch (err) {
      toast(err instanceof Error ? err.message : "Không tải được thư viện video.", "error");
    } finally {
      setLoading(false);
    }
  }, [page, q, channelFilter, toast]);

  useEffect(() => {
    void load();
  }, [load]);

  useEffect(() => {
    api.get<Channel[]>("/api/channels").then(setChannels).catch(() => setChannels([]));
  }, []);

  const totalPages = Math.max(1, Math.ceil(total / perPage));

  return (
    <div className="animate-fadeIn py-8">
      <h1 className="text-2xl font-extrabold text-slate-800 dark:text-slate-100">Thư viện video</h1>
      <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
        Toàn bộ video đã sao lưu của mọi kênh trong tài khoản bạn ({total} video). Tải về máy sẽ phân giải lại link gốc qua máy chủ.
      </p>

      <form
        className="mt-5 grid gap-3 md:grid-cols-[1fr_220px_auto]"
        onSubmit={(e) => { e.preventDefault(); setPage(1); setQ(searchText); }}
      >
        <div className="relative">
          <Search className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <label htmlFor="video-search" className="sr-only">Tìm video theo tiêu đề</label>
          <input id="video-search" value={searchText} onChange={(e) => setSearchText(e.target.value)}
            placeholder="Tìm theo tiêu đề hoặc tác giả..." className="w-full rounded-xl border-2 border-slate-200 bg-white py-2.5 pr-4 pl-10 outline-none focus:border-emerald-500 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100" />
        </div>
        <div>
          <label htmlFor="video-channel" className="sr-only">Lọc theo kênh</label>
          <select id="video-channel" value={channelFilter}
            onChange={(e) => { setChannelFilter(e.target.value); setPage(1); }}
            className="w-full rounded-xl border-2 border-slate-200 bg-white px-3 py-2.5 outline-none focus:border-emerald-500 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100">
            <option value="">Tất cả các kênh</option>
            {channels.map((c) => <option key={c.id} value={c.id}>{c.display_name}</option>)}
          </select>
        </div>
        <button type="submit" className={btnPrimary}>Tìm kiếm</button>
      </form>

      {loading ? (
        <Spinner label="Đang tải thư viện video..." />
      ) : items.length === 0 ? (
        <div className="mt-6">
          <EmptyState title="Không có video nào khớp">
            Thêm kênh và bấm “Đồng bộ ngay”, hoặc thử từ khóa tìm kiếm khác.{" "}
            <Link to="/channels" className="font-semibold text-emerald-600 hover:underline">Đi tới Quản lý kênh</Link>
          </EmptyState>
        </div>
      ) : (
        <>
          <div className="mt-6 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {items.map((v) => (
              <VideoCard key={v.id} video={v} onDelete={(id) => { setItems((xs) => xs.filter((x) => x.id !== id)); setTotal((t) => Math.max(0, t - 1)); }} />
            ))}
          </div>
          {totalPages > 1 && (
            <div className="mt-8 flex items-center justify-center gap-3">
              <button type="button" disabled={page <= 1} onClick={() => setPage((p) => p - 1)} className={btnGhost}>Trang trước</button>
              <span className="text-sm text-slate-500 dark:text-slate-400">Trang {page} / {totalPages}</span>
              <button type="button" disabled={page >= totalPages} onClick={() => setPage((p) => p + 1)} className={btnGhost}>Trang sau</button>
            </div>
          )}
        </>
      )}
    </div>
  );
}

export function LivesPage() {
  const toast = useToast();
  const [lives, setLives] = useState<LiveItem[]>([]);
  const [channels, setChannels] = useState<Channel[]>([]);
  const [loading, setLoading] = useState(true);
  const [statusFilter, setStatusFilter] = useState("");

  const load = useCallback(async () => {
    try {
      setLives(await api.get<LiveItem[]>("/api/lives"));
    } catch (err) {
      toast(err instanceof Error ? err.message : "Không tải được thư viện livestream.", "error");
    } finally {
      setLoading(false);
    }
  }, [toast]);

  useEffect(() => {
    void load();
    api.get<Channel[]>("/api/channels").then(setChannels).catch(() => setChannels([]));
  }, [load]);

  // Đang có buổi ghi thì tự tải lại để cập nhật trạng thái/hết ghi.
  useEffect(() => {
    if (!lives.some((x) => x.is_recording || x.status === "recording")) return;
    const t = window.setInterval(() => void load(), 4000);
    return () => window.clearInterval(t);
  }, [lives, load]);

  const remove = async (live: LiveItem) => {
    if (!window.confirm("Xóa bản ghi live này khỏi thư viện?")) return;
    try {
      await api.delete(`/api/lives/${live.id}`);
      setLives((xs) => xs.filter((x) => x.id !== live.id));
      toast("Đã xóa bản ghi live.", "success");
    } catch (err) {
      toast(err instanceof Error ? err.message : "Xóa thất bại.", "error");
    }
  };

  const shown = statusFilter ? lives.filter((x) => x.status === statusFilter) : lives;
  const channelName = (id: number | null) => channels.find((c) => c.id === id)?.display_name ?? "";

  return (
    <div className="animate-fadeIn py-8">
      <h1 className="text-2xl font-extrabold text-slate-800 dark:text-slate-100">Thư viện livestream</h1>
      <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
        Các buổi live đã ghi của tài khoản bạn ({lives.length} buổi).
      </p>
      <div className="mt-5">
        <RecordLiveForm channels={channels} onStarted={(lv) => setLives((xs) => [lv, ...xs])} />
      </div>
      <div className="mt-5 max-w-xs">
        <label htmlFor="live-status" className="sr-only">Lọc theo trạng thái</label>
        <select id="live-status" value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)}
          className="w-full rounded-xl border-2 border-slate-200 bg-white px-3 py-2.5 outline-none focus:border-emerald-500 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100">
          <option value="">Tất cả trạng thái</option>
          <option value="live">Đang live</option>
          <option value="recording">Đang ghi</option>
          <option value="ended">Đã kết thúc</option>
          <option value="scheduled">Sắp live</option>
          <option value="failed">Lỗi</option>
        </select>
      </div>

      {loading ? (
        <Spinner label="Đang tải thư viện livestream..." />
      ) : shown.length === 0 ? (
        <div className="mt-6">
          <EmptyState title="Chưa có buổi live nào được lưu">
            Thêm kênh, bật “Tự động ghi livestream” và chờ kênh lên sóng — hoặc mở chi tiết kênh để thêm bản ghi thủ công.
          </EmptyState>
        </div>
      ) : (
        <ul className="mt-6 space-y-3">
          {shown.map((lv) => (
            <li key={lv.id} className="flex flex-wrap items-center gap-3 rounded-2xl bg-white p-4 shadow dark:bg-slate-800">
              <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-red-100 text-red-600 dark:bg-red-950/50">
                <MonitorPlay className="h-6 w-6" />
              </div>
              <div className="min-w-0 flex-1">
                <p className="truncate font-semibold text-slate-800 dark:text-slate-100">{lv.title || "(Buổi live không tên)"}</p>
                <p className="text-xs text-slate-400">
                  Lưu lúc {formatDate(lv.created_at)}{channelName(lv.channel_id) ? ` · Kênh: ${channelName(lv.channel_id)}` : ""}
                </p>
              </div>
              <StatusBadge status={lv.status} />
              <LiveActions live={lv} onChanged={(updated) =>
                setLives((xs) => xs.map((x) => (x.id === updated.id ? updated : x)))} />
              {lv.stream_url && (
                <a href={lv.stream_url} target="_blank" rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 px-3 py-1.5 text-sm font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-600 dark:text-slate-200">
                  <ExternalLink className="h-4 w-4" /> Mở link gốc
                </a>
              )}
              <button type="button" onClick={() => void remove(lv)} aria-label="Xóa bản ghi live"
                className="inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-sm font-medium text-red-600 hover:bg-red-50 dark:hover:bg-red-950/40">
                <Trash2 className="h-4 w-4" /> Xóa
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
