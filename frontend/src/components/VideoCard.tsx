import { useState } from "react";
import { Clapperboard, Download, ExternalLink, Loader2, Trash2 } from "lucide-react";
import { api, mergedUrl, streamUrl } from "../lib/api";
import type { VideoItem } from "../lib/api";
import { useToast } from "./ui";
import { formatDuration, initials, slugifyFilename } from "../lib/format";

export function Avatar({ name, src, size = "md" }: { name: string; src?: string; size?: "sm" | "md" | "lg" }) {
  const [broken, setBroken] = useState(false);
  const cls = size === "lg" ? "h-20 w-20 text-2xl" : size === "sm" ? "h-9 w-9 text-xs" : "h-14 w-14 text-lg";
  if (src && !broken) {
    return (
      <img src={src} alt={`Ảnh đại diện ${name}`} loading="lazy" onError={() => setBroken(true)}
        className={`${cls} shrink-0 rounded-full object-cover ring-2 ring-emerald-100 dark:ring-emerald-900`} />
    );
  }
  return (
    <span className={`${cls} flex shrink-0 items-center justify-center rounded-full bg-gradient-to-br from-emerald-500 to-blue-500 font-bold text-white`}>
      {initials(name)}
    </span>
  );
}

export function VideoCard({ video, onDelete }: { video: VideoItem; onDelete?: (id: number) => void }) {
  const toast = useToast();
  const [busy, setBusy] = useState(false);
  const [imgBroken, setImgBroken] = useState(false);

  const download = async () => {
    setBusy(true);
    try {
      const info = await api.post<{
        title: string;
        webpage_url?: string;
        video_formats: { url: string; ext: string; height?: number; kind?: string }[];
      }>(`/api/videos/${video.id}/download-info`, {});
      const best = info.video_formats?.[0];
      if (!best) {
        toast("Không lấy được định dạng tải cho video này (link nguồn có thể đã hết hạn).", "error");
        return;
      }
      const href = best.kind === "video_only"
        ? mergedUrl(info.webpage_url || video.source_url, best.height || 0,
            slugifyFilename(info.title || video.title, "mp4"))
        : streamUrl(best.url, slugifyFilename(info.title || video.title, best.ext || "mp4"));
      window.open(href, "_blank");
      toast("Đang tải video qua máy chủ...", "success");
    } catch (err) {
      toast(err instanceof Error ? err.message : "Không tải được video.", "error");
    } finally {
      setBusy(false);
    }
  };

  const remove = async () => {
    if (!window.confirm("Xóa video này khỏi thư viện? File ở nền tảng gốc không bị ảnh hưởng.")) return;
    try {
      await api.delete(`/api/videos/${video.id}`);
      toast("Đã xóa video khỏi thư viện.", "success");
      onDelete?.(video.id);
    } catch (err) {
      toast(err instanceof Error ? err.message : "Xóa thất bại.", "error");
    }
  };

  return (
    <article className="overflow-hidden rounded-2xl bg-white shadow transition hover:-translate-y-0.5 hover:shadow-lg dark:bg-slate-800">
      <div className="relative aspect-video bg-slate-100 dark:bg-slate-700">
        {video.thumbnail && !imgBroken ? (
          <img src={video.thumbnail} alt={video.title} loading="lazy" onError={() => setImgBroken(true)} className="h-full w-full object-cover" />
        ) : (
          <div className="flex h-full w-full items-center justify-center text-slate-400"><Clapperboard className="h-12 w-12" /></div>
        )}
        <span className="absolute right-2 bottom-2 rounded-md bg-black/70 px-1.5 py-0.5 text-xs font-semibold text-white">
          {formatDuration(video.duration_sec)}
        </span>
      </div>
      <div className="p-4">
        <h3 className="line-clamp-2 min-h-10 font-semibold text-slate-800 dark:text-slate-100">{video.title || "(Không có tiêu đề)"}</h3>
        <p className="mt-1 truncate text-sm text-slate-500 dark:text-slate-400">{video.uploader || "—"}</p>
        <div className="mt-3 flex flex-wrap gap-2">
          <button type="button" onClick={download} disabled={busy}
            className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-500 px-3 py-1.5 text-sm font-semibold text-white transition hover:bg-emerald-600 disabled:opacity-60">
            {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Download className="h-4 w-4" />}
            Tải về máy
          </button>
          <a href={video.source_url} target="_blank" rel="noopener noreferrer"
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 px-3 py-1.5 text-sm font-medium text-slate-700 transition hover:bg-slate-50 dark:border-slate-600 dark:text-slate-200 dark:hover:bg-slate-700">
            <ExternalLink className="h-4 w-4" /> Link gốc
          </a>
          <button type="button" onClick={remove} aria-label="Xóa video khỏi thư viện"
            className="inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-sm font-medium text-red-600 transition hover:bg-red-50 dark:hover:bg-red-950/40">
            <Trash2 className="h-4 w-4" /> Xóa
          </button>
        </div>
      </div>
    </article>
  );
}
