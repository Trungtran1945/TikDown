// Lớp gọi API tới backend (proxy /api khi chạy dev, cùng origin khi production).
const BASE = (import.meta.env.VITE_API_BASE_URL as string | undefined) ?? "";
const TOKEN_KEY = "tikdou-clone-token";

export function getStoredToken(): string | null {
  try {
    return localStorage.getItem(TOKEN_KEY);
  } catch {
    return null;
  }
}

export function setStoredToken(token: string | null) {
  try {
    if (token) localStorage.setItem(TOKEN_KEY, token);
    else localStorage.removeItem(TOKEN_KEY);
  } catch {
    /* bỏ qua */
  }
}

export class ApiError extends Error {
  status: number;
  constructor(message: string, status: number) {
    super(message);
    this.status = status;
  }
}

async function request<T>(path: string, init: RequestInit = {}): Promise<T> {
  const headers: Record<string, string> = {
    ...(init.headers as Record<string, string> | undefined),
  };
  const token = getStoredToken();
  if (token && !headers.Authorization) headers.Authorization = `Bearer ${token}`;
  if (init.body && !headers["Content-Type"]) headers["Content-Type"] = "application/json";

  const res = await fetch(`${BASE}${path}`, {
    credentials: "include",
    ...init,
    headers,
  });
  const text = await res.text();
  let data: unknown = null;
  try {
    data = text ? JSON.parse(text) : null;
  } catch {
    data = text;
  }
  if (!res.ok) {
    const detail =
      (data as { detail?: string } | null)?.detail ??
      (typeof data === "string" && data ? data : null) ??
      `Yêu cầu thất bại (${res.status}).`;
    throw new ApiError(typeof detail === "string" ? detail : "Yêu cầu thất bại.", res.status);
  }
  return data as T;
}

export const api = {
  get: <T>(path: string) => request<T>(path),
  post: <T>(path: string, body?: unknown) =>
    request<T>(path, { method: "POST", body: body === undefined ? undefined : JSON.stringify(body) }),
  patch: <T>(path: string, body: unknown) =>
    request<T>(path, { method: "PATCH", body: JSON.stringify(body) }),
  delete: <T>(path: string) => request<T>(path, { method: "DELETE" }),
};

/** URL tải file qua proxy của backend (đặt Content-Disposition + tải liên tục). */
export function streamUrl(fileUrl: string, filename: string): string {
  return `${BASE}/api/download/stream?url=${encodeURIComponent(fileUrl)}&filename=${encodeURIComponent(filename)}`;
}

/** URL tải file livestream đã ghi bằng ffmpeg trên backend. */
export function liveDownloadUrl(liveId: number): string {
  return `${BASE}/api/lives/${liveId}/download`;
}

/** URL phát trực tiếp file livestream đã ghi để xem trước trong hộp thoại cắt. */
export function liveStreamUrl(liveId: number): string {
  return `${BASE}/api/lives/${liveId}/stream`;
}

/** Gọi backend cắt đoạn [startSec, endSec] của file đã ghi rồi tải kết quả về máy. */
export async function downloadLiveTrim(liveId: number, startSec: number, endSec: number): Promise<void> {
  const headers: Record<string, string> = { "Content-Type": "application/json" };
  const token = getStoredToken();
  if (token) headers.Authorization = `Bearer ${token}`;
  const res = await fetch(`${BASE}/api/lives/${liveId}/trim`, {
    method: "POST", credentials: "include", headers,
    body: JSON.stringify({ start_sec: startSec, end_sec: endSec }),
  });
  if (!res.ok) {
    let detail = `Cắt video thất bại (${res.status}).`;
    try {
      const data = await res.json();
      if (data?.detail) detail = data.detail;
    } catch { /* giữ câu mặc định */ }
    throw new ApiError(detail, res.status);
  }
  const url = URL.createObjectURL(await res.blob());
  const a = document.createElement("a");
  a.href = url;
  a.download = `live-${liveId}-clip-${Math.round(startSec)}s-${Math.round(endSec)}s.mp4`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 4000);
}

/** URL tải bản đã gộp hình + tiếng (video DASH tách luồng, vd YouTube) qua yt-dlp/ffmpeg. */
export function mergedUrl(pageUrl: string, height: number, filename: string): string {
  return `${BASE}/api/download/merged?url=${encodeURIComponent(pageUrl)}&height=${height}&filename=${encodeURIComponent(filename)}`;
}

// --------------------------------------------------------------------------- #
export interface User {
  id: number;
  username: string;
  fullname: string;
  email: string;
  phone: string;
  address: string;
  role: "user" | "admin";
  is_active: boolean;
  created_at?: string | null;
}

export interface Plan {
  id: number;
  slug: string;
  name: string;
  tagline: string;
  monthly_price: number;
  max_channels: number;
  storage_gb: number;
  features: string[];
  sort_order: number;
  is_popular: boolean;
}

export interface SubscriptionInfo {
  plan: Plan | null;
  status: string;
  ends_at: string | null;
  months: number;
  max_channels: number;
  unlimited?: boolean;
  channels_used: number;
  storage_gb: number;
  storage_used_bytes: number;
  storage_used_gb: number;
}

export interface Me extends User {
  subscription?: SubscriptionInfo;
}

export interface Channel {
  id: number;
  platform: string;
  platform_name: string;
  url: string;
  username: string;
  display_name: string;
  avatar_url: string;
  description: string;
  auto_video: boolean;
  auto_live: boolean;
  last_synced_at: string | null;
  created_at: string | null;
  video_count: number;
  live_count: number;
}

export interface VideoItem {
  id: number;
  channel_id: number | null;
  source_url: string;
  title: string;
  thumbnail: string;
  uploader: string;
  duration_sec: number;
  filesize: number;
  ext: string;
  view_count: number;
  published_at: string;
  status: string;
  created_at: string | null;
}

export interface LiveItem {
  id: number;
  channel_id: number | null;
  title: string;
  thumbnail: string;
  stream_url: string;
  status: string;
  duration_sec: number;
  filesize: number;
  started_at: string;
  created_at: string | null;
  has_file?: boolean;
  is_recording?: boolean;
}

export interface BankInfo {
  bank_code: string;
  bank_name: string;
  account_no: string;
  account_name: string;
}

export interface Order {
  id: number;
  user_id: number;
  kind: "plan" | "addon";
  plan_slug: string;
  months: number;
  gb: number;
  amount: number;
  transfer_content: string;
  status: string;
  created_at: string | null;
  confirmed_at: string | null;
  bank: BankInfo;
  qr_url: string;
  username?: string;
  message?: string;
}

export interface FormatItem {
  format_id: string;
  ext: string;
  width: number;
  height: number;
  fps: number;
  filesize: number;
  vcodec: string;
  acodec: string;
  abr: number;
  tbr: number;
  format_note: string;
  note: string;
  url: string;
  has_watermark: boolean;
  kind?: "combined" | "video_only" | "audio_only";
}

export interface ParseResult {
  id: string;
  title: string;
  uploader: string;
  uploader_id: string;
  duration: number;
  thumbnail: string;
  view_count: number;
  like_count: number;
  comment_count: number;
  upload_date: string;
  description: string;
  webpage_url: string;
  extractor: string;
  platform: string;
  platform_name: string;
  is_live: boolean;
  live_status: string;
  video_formats: FormatItem[];
  audio_formats: FormatItem[];
  video_id?: number;
}

export interface SupportMessage {
  id: number;
  user_id: number;
  sender_role: "user" | "admin";
  body: string;
  created_at: string | null;
}

export interface SyncResult {
  channel_id: number;
  fetched: number;
  new_videos: number;
  new_lives: number;
  channel?: Channel;
}
