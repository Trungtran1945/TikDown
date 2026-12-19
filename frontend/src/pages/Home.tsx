import { useState } from "react";
import type { FormEvent } from "react";
import { Link, useNavigate } from "react-router-dom";
import {
  BadgeCheck, ChevronDown, Clapperboard, CloudUpload, Download, Eye, Heart,
  Link2, MessageCircle, MonitorPlay, Music4, RefreshCcw, ShieldCheck, Star,
  Timer, UserRound, Zap,
} from "lucide-react";
import { api, mergedUrl, streamUrl } from "../lib/api";
import type { FormatItem, ParseResult } from "../lib/api";
import { useAuth } from "../lib/auth";
import { useToast } from "../components/ui";
import { formatBytes, formatCount, formatDuration, slugifyFilename } from "../lib/format";

function looksLikeChannelUrl(raw: string): boolean {
  try {
    const u = new URL(raw.trim());
    const path = u.pathname.replace(/\/+$/, "");
    return /\/(@[\w.\-]+|user\/[\w.\-]+|channel\/[\w.\-]+)$/.test(path);
  } catch {
    return false;
  }
}

function formatQuality(f: FormatItem): string {
  const parts: string[] = [];
  if (f.height) parts.push(`${f.height}p`);
  if (f.fps) parts.push(`${Math.round(f.fps)}fps`);
  if (f.format_note) parts.push(f.format_note);
  if (f.has_watermark) parts.push("có watermark");
  if (f.kind === "video_only") parts.push("chưa kèm tiếng — sẽ gộp khi tải");
  parts.push((f.ext || "").toUpperCase());
  if (f.filesize) parts.push(formatBytes(f.filesize));
  return parts.join(" · ");
}

export default function Home() {
  const { user } = useAuth();
  const toast = useToast();
  const navigate = useNavigate();
  const [url, setUrl] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [result, setResult] = useState<ParseResult | null>(null);
  const [addingChannel, setAddingChannel] = useState(false);
  const [openFaq, setOpenFaq] = useState<number | null>(0);

  const onSubmit = async (e: FormEvent) => {
    e.preventDefault();
    const raw = url.trim();
    if (!raw) return;
    setLoading(true);
    setError("");
    setResult(null);
    try {
      const data = await api.post<ParseResult>("/api/download/parse", { url: raw });
      setResult(data);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Không phân giải được liên kết này.");
    } finally {
      setLoading(false);
    }
  };

  const addAsChannel = async () => {
    if (!user) {
      navigate("/login");
      return;
    }
    setAddingChannel(true);
    try {
      await api.post("/api/channels", { url: url.trim(), auto_video: true, auto_live: true });
      toast("Đã thêm kênh. Bấm “Đồng bộ ngay” trong Quản lý kênh để lấy video mới nhất.", "success");
      navigate("/channels");
    } catch (err) {
      toast(err instanceof Error ? err.message : "Không thêm được kênh.", "error");
    } finally {
      setAddingChannel(false);
    }
  };

  const faqs = [
    {
      q: "TikDou có miễn phí không?",
      a: "Có gói Miễn phí (1 kênh, 10 GB) để bắt đầu. Khi cần nhiều kênh hoặc dung lượng lớn hơn, bạn nâng cấp lên các gói trả phí theo tháng, quý hoặc năm.",
    },
    {
      q: "Tôi được phép tải nội dung nào?",
      a: "Chỉ nội dung do bạn tạo ra hoặc nội dung bạn được phép tải và lưu trữ. Bạn tự chịu trách nhiệm pháp lý về nội dung mình yêu cầu hệ thống sao lưu.",
    },
    {
      q: "Có an toàn không?",
      a: "Tài khoản có mật khẩu được băm và phiên đăng nhập bảo mật; mỗi người dùng chỉ thấy kênh, video và đơn hàng của chính mình.",
    },
    {
      q: "Tốc độ tải xuống như thế nào?",
      a: "File được tải qua máy chủ của dịch vụ nên tốc độ phụ thuộc vào mạng của bạn và máy chủ nguồn. Chất lượng được giữ nguyên như bản gốc khi có thể.",
    },
    {
      q: "Có giới hạn số lượng tải xuống không?",
      a: "Công cụ tải lẻ bằng link không lưu bản sao trên máy chủ. Phần sao lưu tự động bị giới hạn theo gói: số kênh và dung lượng lưu trữ tối đa.",
    },
    {
      q: "Có hoạt động trên điện thoại không?",
      a: "Có. Giao diện web chạy trên trình duyệt điện thoại và máy tính; thư viện video, livestream dùng được cả trên mobile.",
    },
  ];

  const testimonials = [
    {
      name: "Anh Tuấn", initial: "A", color: "bg-emerald-500",
      text: "Mình làm nội dung nên cần lưu lại toàn bộ video và buổi live của chính kênh mình. Hệ thống chạy nền, không phải ngồi canh nữa. Giao diện đẹp và dễ dùng.",
    },
    {
      name: "Mai Linh", initial: "M", color: "bg-purple-500",
      text: "Tính năng tải hàng loạt rất tiện lợi! Tôi quản lý nhiều kênh TikTok và dịch vụ giúp tôi tiết kiệm rất nhiều thời gian.",
    },
    {
      name: "Hoàng Nam", initial: "H", color: "bg-amber-500",
      text: "Chức năng tự động ghi livestream đúng thứ tôi cần. Kênh của shop lên live mỗi tối, giờ buổi nào cũng có bản lưu để cắt lại làm video review.",
    },
  ];

  return (
    <div className="animate-fadeIn">
      {/* Thẻ dịch vụ chị em */}
      <div className="mx-auto max-w-6xl pt-4">
        <div className="flex flex-col gap-3 sm:flex-row">
          <a href="https://yylives.site" target="_blank" rel="noopener noreferrer"
            className="flex flex-1 items-center gap-3 rounded-xl border border-yellow-200 bg-yellow-50 px-4 py-3 text-gray-800 transition-shadow hover:shadow-md dark:border-yellow-900 dark:bg-yellow-950/40 dark:text-yellow-100">
            <span className="text-2xl" aria-hidden="true">📺</span>
            <span className="min-w-0 flex-1">
              <span className="block truncate text-sm"><b>YYLive</b><span className="hidden text-gray-500 md:inline dark:text-slate-400"> · YY (yy.com)</span></span>
              <span className="block text-xs text-gray-600 dark:text-slate-300">Tự động lưu livestream &amp; video ngắn của kênh YY</span>
            </span>
            <span className="whitespace-nowrap text-xs font-semibold text-green-700 dark:text-emerald-300">Dùng thử 3 ngày →</span>
          </a>
          <a href="https://xhslives.site" target="_blank" rel="noopener noreferrer"
            className="flex flex-1 items-center gap-3 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-gray-800 transition-shadow hover:shadow-md dark:border-rose-900 dark:bg-rose-950/40 dark:text-rose-100">
            <span className="text-2xl" aria-hidden="true">📕</span>
            <span className="min-w-0 flex-1">
              <span className="block truncate text-sm"><b>XHSLive</b><span className="hidden text-gray-500 md:inline dark:text-slate-400"> · Xiaohongshu (小红书 / RedNote)</span></span>
              <span className="block text-xs text-gray-600 dark:text-slate-300">Tự động lưu livestream &amp; video của kênh Xiaohongshu</span>
            </span>
            <span className="whitespace-nowrap text-xs font-semibold text-green-700 dark:text-emerald-300">Dùng thử 3 ngày →</span>
          </a>
        </div>
        <p className="mt-1 text-center text-[11px] text-gray-500 dark:text-slate-400">
          Web riêng, cần đăng ký tài khoản riêng (gói TikDou không dùng bên đó).
        </p>
      </div>

      {/* Hero + tải nhanh */}
      <section className="relative mt-4 overflow-hidden rounded-3xl bg-gradient-to-br from-emerald-50 via-blue-50 to-purple-50 px-4 py-8 dark:from-slate-900 dark:via-slate-900 dark:to-slate-800">
        <div className="relative z-10 mx-auto max-w-6xl">
          <div className="mb-5 text-center">
            <h1 className="mb-3 text-2xl leading-tight font-extrabold text-transparent md:text-3xl bg-gradient-to-r from-emerald-600 to-blue-600 bg-clip-text">
              Tự Động Sao Lưu Livestream &amp; Video Kênh Của Bạn
            </h1>
            <p className="text-gray-700 dark:text-slate-200">Kênh vừa lên live là hệ thống ghi lại ngay — không cần ngồi canh</p>
            <p className="mt-1 text-sm text-gray-600 dark:text-slate-300">Hoặc dán link bên dưới để tải lẻ một video bạn có quyền tải</p>
            <p className="mt-2 text-sm font-medium text-gray-600 dark:text-slate-300">
              TikTok • Douyin • YouTube • Facebook • Instagram • X (Twitter) • Xiaohongshu
            </p>
          </div>

          <div className="mx-auto max-w-3xl">
            <div className="rounded-2xl bg-white/95 p-3 shadow-xl backdrop-blur-lg dark:bg-slate-900/95">
              <form onSubmit={onSubmit} className="flex flex-col gap-3 sm:flex-row">
                <div className="relative flex-1">
                  <Link2 className="pointer-events-none absolute top-1/2 left-4 h-5 w-5 -translate-y-1/2 text-slate-400" />
                  <label htmlFor="videoUrl" className="sr-only">Link video hoặc kênh</label>
                  <input
                    id="videoUrl" type="text" value={url} required
                    onChange={(e) => setUrl(e.target.value)}
                    placeholder="Dán link TikTok, Douyin, YouTube, Facebook, Instagram, X, Xiaohongshu..."
                    className="w-full rounded-xl border-2 border-slate-200 py-3.5 pr-4 pl-12 text-base transition outline-none focus:border-emerald-500 focus:ring-2 focus:ring-emerald-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100 dark:focus:ring-emerald-900/40"
                  />
                </div>
                <button type="submit" disabled={loading}
                  className="flex w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-emerald-500 to-emerald-600 px-8 py-3.5 font-bold whitespace-nowrap text-white shadow-lg transition hover:scale-[1.03] hover:from-emerald-600 hover:to-emerald-700 disabled:opacity-60 sm:w-auto">
                  <Download className="h-5 w-5" /> <span>Tải Xuống</span>
                </button>
              </form>

              {loading && (
                <div className="py-8 text-center" role="status">
                  <div className="gradient-spinner" />
                  <p className="mt-4 animate-pulse font-medium text-slate-600 dark:text-slate-300">Đang xử lý...</p>
                </div>
              )}

              {error && !loading && (
                <p className="mt-4 rounded-xl bg-red-50 px-4 py-3 text-sm text-red-700 dark:bg-red-950/50 dark:text-red-200" role="alert">
                  {error}
                </p>
              )}

              {result && !loading && (
                <div className="animate-fadeIn mt-6">
                  <div className="mb-6 overflow-hidden rounded-xl bg-white shadow-lg dark:bg-slate-800">
                    <div className="flex flex-col md:flex-row">
                      <div className="flex h-48 w-full shrink-0 bg-slate-100 md:h-32 md:w-32 dark:bg-slate-700">
                        {result.thumbnail ? (
                          <img src={result.thumbnail} alt="Ảnh đại diện video" className="h-full w-full object-cover" loading="lazy" />
                        ) : (
                          <div className="flex h-full w-full items-center justify-center text-slate-400"><Clapperboard className="h-10 w-10" /></div>
                        )}
                      </div>
                      <div className="flex-1 p-4 md:p-5">
                        <h2 className="mb-2 line-clamp-2 text-lg font-bold text-slate-800 md:text-xl dark:text-slate-100">{result.title}</h2>
                        <div className="mb-2 flex flex-wrap items-center gap-3 text-sm text-slate-600 dark:text-slate-300">
                          <span className="flex items-center gap-1.5">
                            <UserRound className="h-4 w-4 text-purple-500" />
                            <span className="font-medium">{result.uploader || "Không rõ tác giả"}</span>
                          </span>
                          {result.duration > 0 && (
                            <span className="flex items-center gap-1.5">
                              <Timer className="h-4 w-4 text-blue-500" /> {formatDuration(result.duration)}
                            </span>
                          )}
                          <span className="rounded-full bg-emerald-100 px-2.5 py-0.5 text-xs font-semibold text-emerald-700 dark:bg-emerald-950 dark:text-emerald-300">
                            {result.platform_name}
                          </span>
                        </div>
                        <div className="flex flex-wrap gap-4 text-xs text-slate-500 dark:text-slate-400">
                          {result.view_count > 0 && <span className="flex items-center gap-1"><Eye className="h-3.5 w-3.5" /> {formatCount(result.view_count)}</span>}
                          {result.like_count > 0 && <span className="flex items-center gap-1"><Heart className="h-3.5 w-3.5" /> {formatCount(result.like_count)}</span>}
                          {result.comment_count > 0 && <span className="flex items-center gap-1"><MessageCircle className="h-3.5 w-3.5" /> {formatCount(result.comment_count)}</span>}
                          <a href={result.webpage_url} target="_blank" rel="noopener noreferrer" className="font-medium text-emerald-600 hover:underline dark:text-emerald-400">
                            Xem trên nền tảng gốc
                          </a>
                        </div>
                      </div>
                    </div>
                  </div>

                  <div className="space-y-5">
                    <section className="rounded-xl bg-white p-5 shadow-lg md:p-6 dark:bg-slate-800" aria-label="Tải video">
                      <div className="mb-4 flex items-center">
                        <div className="mr-3 flex h-10 w-10 items-center justify-center rounded-lg bg-gradient-to-br from-purple-500 to-pink-500">
                          <Clapperboard className="h-6 w-6 text-white" />
                        </div>
                        <div>
                          <h3 className="font-bold text-slate-800 dark:text-slate-100">Tải Video</h3>
                          <p className="text-sm text-slate-500 dark:text-slate-400">Chọn chất lượng phù hợp</p>
                        </div>
                      </div>
                      {result.video_formats.length === 0 ? (
                        <p className="text-sm text-slate-500 dark:text-slate-400">Không có định dạng video tải trực tiếp cho link này.</p>
                      ) : (
                        <ul className="space-y-2">
                          {result.video_formats.map((f, i) => (
                            <li key={`${f.format_id}-${i}`} className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-slate-200 px-3 py-2.5 dark:border-slate-700">
                              <span className="text-sm text-slate-700 dark:text-slate-200">
                                {formatQuality(f)}
                                {i === 0 && <span className="ml-2 rounded-full bg-emerald-100 px-2 py-0.5 text-xs font-semibold text-emerald-700 dark:bg-emerald-950 dark:text-emerald-300">Khuyến nghị</span>}
                              </span>
                              <a href={f.kind === "video_only"
                                ? mergedUrl(result.webpage_url, f.height || 0, slugifyFilename(result.title, "mp4"))
                                : streamUrl(f.url, slugifyFilename(result.title, f.ext || "mp4"))}
                                className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-500 px-3 py-1.5 text-sm font-semibold text-white transition hover:bg-emerald-600">
                                <Download className="h-4 w-4" /> Tải xuống
                              </a>
                            </li>
                          ))}
                        </ul>
                      )}
                    </section>

                    <section className="rounded-xl bg-white p-5 shadow-lg md:p-6 dark:bg-slate-800" aria-label="Tải audio">
                      <div className="mb-4 flex items-center">
                        <div className="mr-3 flex h-10 w-10 items-center justify-center rounded-lg bg-gradient-to-br from-emerald-500 to-teal-500">
                          <Music4 className="h-6 w-6 text-white" />
                        </div>
                        <div>
                          <h3 className="font-bold text-slate-800 dark:text-slate-100">Tải Audio</h3>
                          <p className="text-sm text-slate-500 dark:text-slate-400">Chỉ tải nhạc nền</p>
                        </div>
                      </div>
                      {result.audio_formats.length === 0 ? (
                        <p className="text-sm text-slate-500 dark:text-slate-400">Không có luồng audio tách riêng cho link này.</p>
                      ) : (
                        <ul className="space-y-2">
                          {result.audio_formats.map((f, i) => (
                            <li key={`${f.format_id}-${i}`} className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-slate-200 px-3 py-2.5 dark:border-slate-700">
                              <span className="text-sm text-slate-700 dark:text-slate-200">
                                {(f.ext || "").toUpperCase()}{f.abr ? ` · ${Math.round(f.abr)} kbps` : ""}{f.filesize ? ` · ${formatBytes(f.filesize)}` : ""}
                              </span>
                              <a href={streamUrl(f.url, slugifyFilename(result.title, f.ext || "m4a"))}
                                className="inline-flex items-center gap-1.5 rounded-lg bg-teal-500 px-3 py-1.5 text-sm font-semibold text-white transition hover:bg-teal-600">
                                <Download className="h-4 w-4" /> Tải xuống
                              </a>
                            </li>
                          ))}
                        </ul>
                      )}
                    </section>
                  </div>

                  <div className="mt-5 rounded-xl bg-amber-50 p-4 text-sm text-amber-900 dark:bg-amber-950/40 dark:text-amber-200">
                    <p className="font-semibold">💡 Lưu ý:</p>
                    <ul className="mt-1 list-disc space-y-0.5 pl-5">
                      <li>Chất lượng giữ nguyên như bản gốc trên nền tảng nguồn</li>
                      <li>TikDou không lưu bản sao nào trên máy chủ ở công cụ này</li>
                      <li>Chỉ tải nội dung do bạn tạo ra hoặc nội dung bạn được phép tải — bạn tự chịu trách nhiệm pháp lý về việc sử dụng nội dung tải về <Link to="/terms" className="font-semibold underline">xem điều khoản</Link></li>
                    </ul>
                  </div>

                  {looksLikeChannelUrl(url) && (
                    <button type="button" onClick={addAsChannel} disabled={addingChannel}
                      className="mt-4 inline-flex items-center gap-2 rounded-xl bg-blue-500 px-5 py-2.5 font-semibold text-white transition hover:bg-blue-600 disabled:opacity-60">
                      <MonitorPlay className="h-5 w-5" />
                      {user ? "Thêm kênh này để sao lưu tự động" : "Đăng nhập để thêm kênh sao lưu tự động"}
                    </button>
                  )}
                </div>
              )}
            </div>
          </div>
        </div>
      </section>

      {/* Khỏi phải dán link từng video */}
      <section className="mx-auto max-w-6xl px-2 py-10 text-center">
        <h2 className="text-xl font-extrabold text-slate-800 md:text-2xl dark:text-slate-100">🚀 Khỏi phải dán link từng video nữa</h2>
        <p className="mx-auto mt-2 max-w-2xl text-slate-600 dark:text-slate-300">
          Thêm kênh của bạn (hoặc kênh bạn được phép sao lưu) một lần, TikDou tự sao lưu 24/7 vào không gian lưu trữ riêng của tài khoản bạn:
        </p>
        <div className="mt-6 grid gap-4 md:grid-cols-3">
          {[
            { icon: "🔴", title: "Lưu lại buổi live", text: "Kênh vừa lên live là hệ thống lưu ngay, không cần bạn ngồi canh" },
            { icon: "🎬", title: "Sao lưu video mới", text: "Kênh đăng video mới là có ngay bản lưu chất lượng gốc" },
            { icon: "☁️", title: "Lưu thẳng lên Google Drive", text: "Xem lại mọi lúc, không chiếm ổ cứng máy bạn" },
          ].map((c) => (
            <div key={c.title} className="rounded-2xl bg-white p-5 text-left shadow dark:bg-slate-800">
              <div className="text-2xl" aria-hidden="true">{c.icon}</div>
              <h3 className="mt-2 font-bold text-slate-800 dark:text-slate-100">{c.title}</h3>
              <p className="mt-1 text-sm text-slate-600 dark:text-slate-300">{c.text}</p>
            </div>
          ))}
        </div>
        <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
          <Link to={user ? "/channels" : "/register"} className="rounded-xl bg-emerald-500 px-6 py-3 font-bold text-white shadow transition hover:bg-emerald-600">
            Dùng thử miễn phí 3 ngày
          </Link>
          <Link to="/upgrade" className="rounded-xl border border-slate-300 bg-white px-6 py-3 font-semibold text-slate-700 transition hover:bg-slate-50 dark:border-slate-600 dark:bg-slate-800 dark:text-slate-200">
            Xem bảng giá
          </Link>
        </div>
        <p className="mx-auto mt-6 max-w-3xl border-l-4 border-red-400 bg-red-50 px-4 py-3 text-left text-sm text-slate-700 dark:bg-red-950/30 dark:text-slate-200">
          <b>Không phải dán link từng lần:</b> thêm kênh của bạn một lần, TikDou chạy nền 24/7 và{" "}
          <b>tự ghi lại mọi buổi livestream</b> cùng video mới, lưu thẳng vào không gian lưu trữ riêng của bạn.
        </p>
      </section>

      {/* Tính năng nổi bật */}
      <section className="mx-auto max-w-6xl px-2 py-6">
        <p className="text-center text-xs font-bold tracking-widest text-emerald-600 dark:text-emerald-400">TÍNH NĂNG NỔI BẬT</p>
        <h2 className="mt-2 text-center text-2xl font-extrabold text-slate-800 dark:text-slate-100">Hạ Tầng Lưu Trữ Cho Kênh Của Bạn</h2>
        <p className="mx-auto mt-2 max-w-2xl text-center text-slate-600 dark:text-slate-300">
          Sao lưu tự động video và livestream của kênh bạn sở hữu hoặc được phép lưu trữ, vào không gian riêng của tài khoản
        </p>
        <div className="mt-8 grid gap-5 md:grid-cols-3">
          {[
            { icon: <Clapperboard className="h-7 w-7" />, title: "Sao Lưu Video Tự Động", text: "Kênh bạn theo dõi có video mới là hệ thống tự lưu một bản vào không gian lưu trữ của bạn, giữ nguyên chất lượng gốc" },
            { icon: <MonitorPlay className="h-7 w-7" />, title: "Tự Động Ghi Livestream 24/7", text: "Buổi live trôi qua là mất vĩnh viễn. Hệ thống theo dõi kênh bạn đã thêm và bắt đầu ghi ngay khi kênh lên sóng — kể cả lúc bạn đang ngủ" },
            { icon: <RefreshCcw className="h-7 w-7" />, title: "Cập Nhật Tự Động", text: "Thêm kênh một lần, hệ thống tự kiểm tra và sao lưu nội dung mới — bạn không phải nhớ vào xem có gì mới hay không" },
          ].map((c) => (
            <div key={c.title} className="rounded-2xl bg-white p-6 shadow transition hover:-translate-y-1 hover:shadow-lg dark:bg-slate-800">
              <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-emerald-100 text-emerald-600 dark:bg-emerald-950 dark:text-emerald-300">{c.icon}</div>
              <h3 className="mt-4 font-bold text-slate-800 dark:text-slate-100">{c.title}</h3>
              <p className="mt-1 text-sm text-slate-600 dark:text-slate-300">{c.text}</p>
              <Link to="/channels" className="mt-3 inline-block text-sm font-semibold text-emerald-600 hover:underline dark:text-emerald-400">Tìm hiểu thêm</Link>
            </div>
          ))}
        </div>
        <div className="mt-6 flex flex-wrap items-center justify-center gap-2">
          {["Chất Lượng Gốc", "Tốc Độ Cao", "An Toàn 100%", "Miễn Phí"].map((b) => (
            <span key={b} className="inline-flex items-center gap-1 rounded-full bg-emerald-100 px-3 py-1 text-xs font-semibold text-emerald-700 dark:bg-emerald-950 dark:text-emerald-300">
              <BadgeCheck className="h-3.5 w-3.5" /> {b}
            </span>
          ))}
        </div>
      </section>

      {/* Về TikDou */}
      <section className="mx-auto max-w-6xl px-2 py-10">
        <div className="grid items-start gap-8 md:grid-cols-[1fr_1.4fr]">
          <div>
            <p className="text-xs font-bold tracking-widest text-emerald-600 dark:text-emerald-400">VỀ TIKDOU</p>
            <h2 className="mt-2 text-2xl font-extrabold text-slate-800 dark:text-slate-100">Dịch Vụ Lưu Trữ Tự Động &amp; Riêng Tư</h2>
            <div className="mt-5 flex flex-wrap gap-3">
              <Link to={user ? "/channels" : "/register"} className="rounded-xl bg-emerald-500 px-5 py-2.5 font-semibold text-white transition hover:bg-emerald-600">Bắt Đầu Ngay</Link>
              <a href="#how-it-works" className="rounded-xl border border-slate-300 bg-white px-5 py-2.5 font-semibold text-slate-700 transition hover:bg-slate-50 dark:border-slate-600 dark:bg-slate-800 dark:text-slate-200">Xem Hướng Dẫn</a>
            </div>
          </div>
          <div className="space-y-4">
            {[
              { title: "Phí Là Phí Hạ Tầng", text: "Bạn trả tiền cho dung lượng lưu trữ, băng thông và máy chủ — không phải tiền mua nội dung. Mức phí tính theo dung lượng và số kênh, không phụ thuộc nội dung bạn lưu." },
              { title: "Tự Động Hóa Hoàn Toàn", text: "Tự động phát hiện và tải xuống video/livestream từ TikTok & Douyin nhanh chóng. Quản lý nhiều kênh trong một tài khoản." },
              { title: "Không Gian Lưu Trữ Khủng", text: "Không còn lo lắng về dung lượng, chúng tôi cung cấp bộ nhớ khủng theo nhu cầu người dùng." },
            ].map((c) => (
              <div key={c.title} className="rounded-2xl bg-white p-5 shadow dark:bg-slate-800">
                <h3 className="font-bold text-slate-800 dark:text-slate-100">{c.title}</h3>
                <p className="mt-1 text-sm text-slate-600 dark:text-slate-300">{c.text}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Hướng dẫn */}
      <section id="how-it-works" className="mx-auto max-w-6xl scroll-mt-24 px-2 py-6">
        <p className="text-center text-xs font-bold tracking-widest text-emerald-600 dark:text-emerald-400">HƯỚNG DẪN SỬ DỤNG</p>
        <h2 className="mt-2 text-center text-2xl font-extrabold text-slate-800 dark:text-slate-100">3 Bước Đơn Giản</h2>
        <p className="mt-1 text-center text-slate-500 dark:text-slate-400">Bắt đầu tải video ngay hôm nay</p>
        <div className="mt-8 grid gap-5 md:grid-cols-3">
          {[
            { n: 1, title: "Dán Link", text: "Copy link video hoặc kênh TikTok/Douyin và dán vào ô nhập liệu" },
            { n: 2, title: "Chọn Chế Độ", text: "Chọn tải video đơn, hàng loạt hoặc bật tự động cập nhật" },
            { n: 3, title: "Tải Về", text: "Chọn chất lượng phù hợp và tải video về máy tính/điện thoại" },
          ].map((s) => (
            <div key={s.n} className="relative rounded-2xl bg-white p-6 text-center shadow dark:bg-slate-800">
              <span className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-gradient-to-br from-emerald-500 to-blue-500 text-lg font-extrabold text-white">{s.n}</span>
              <h3 className="mt-3 font-bold text-slate-800 dark:text-slate-100">{s.title}</h3>
              <p className="mt-1 text-sm text-slate-600 dark:text-slate-300">{s.text}</p>
            </div>
          ))}
        </div>
      </section>

      {/* CTA + thống kê */}
      <section className="mx-auto max-w-6xl px-2 py-8">
        <div className="rounded-3xl bg-gradient-to-r from-emerald-600 to-blue-600 px-6 py-10 text-center text-white shadow-xl">
          <h2 className="text-2xl font-extrabold">Sẵn Sàng Bắt Đầu?</h2>
          <p className="mt-2 text-emerald-50">Trải nghiệm TikDou ngay hôm nay và nâng cao hiệu quả quản lý nội dung của bạn</p>
          <div className="mt-5 flex flex-wrap items-center justify-center gap-3">
            <Link to={user ? "/channels" : "/register"} className="rounded-xl bg-white px-6 py-3 font-bold text-emerald-700 shadow transition hover:bg-emerald-50">Đăng Ký Miễn Phí</Link>
            <Link to="/channels" className="rounded-xl border border-white/60 px-6 py-3 font-semibold transition hover:bg-white/10">Tìm Hiểu Thêm</Link>
          </div>
          <div className="mx-auto mt-8 grid max-w-2xl grid-cols-2 gap-4 md:grid-cols-4">
            {[["10K+", "Người dùng"], ["1M+", "Video đã tải"], ["99.9%", "Uptime"], ["24/7", "Hỗ trợ"]].map(([v, l]) => (
              <div key={l}>
                <p className="text-2xl font-extrabold">{v}</p>
                <p className="text-xs text-emerald-100">{l}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* FAQ */}
      <section className="mx-auto max-w-3xl px-2 py-8">
        <p className="text-center text-xs font-bold tracking-widest text-emerald-600 dark:text-emerald-400">CÂU HỎI THƯỜNG GẶP</p>
        <h2 className="mt-2 text-center text-2xl font-extrabold text-slate-800 dark:text-slate-100">Có Thắc Mắc?</h2>
        <p className="mt-1 text-center text-slate-500 dark:text-slate-400">Tìm câu trả lời cho những câu hỏi phổ biến nhất</p>
        <div className="mt-6 space-y-3">
          {faqs.map((f, i) => (
            <div key={f.q} className="overflow-hidden rounded-xl bg-white shadow dark:bg-slate-800">
              <button type="button" onClick={() => setOpenFaq(openFaq === i ? null : i)}
                aria-expanded={openFaq === i}
                className="flex w-full items-center justify-between gap-3 px-5 py-4 text-left font-semibold text-slate-800 dark:text-slate-100">
                <span>{f.q}</span>
                <ChevronDown className={`h-5 w-5 shrink-0 transition ${openFaq === i ? "rotate-180" : ""}`} />
              </button>
              {openFaq === i && <p className="animate-fadeIn px-5 pb-4 text-sm text-slate-600 dark:text-slate-300">{f.a}</p>}
            </div>
          ))}
        </div>
      </section>

      {/* Đánh giá */}
      <section className="mx-auto max-w-6xl px-2 py-8 pb-4">
        <p className="text-center text-xs font-bold tracking-widest text-emerald-600 dark:text-emerald-400">ĐÁNH GIÁ</p>
        <h2 className="mt-2 text-center text-2xl font-extrabold text-slate-800 dark:text-slate-100">Người Dùng Nói Gì?</h2>
        <p className="mt-1 text-center text-slate-500 dark:text-slate-400">Hàng ngàn người dùng hài lòng đã tin tưởng TikDou</p>
        <div className="mt-8 grid gap-5 md:grid-cols-3">
          {testimonials.map((t) => (
            <figure key={t.name} className="rounded-2xl bg-white p-6 shadow dark:bg-slate-800">
              <div className="flex items-center gap-3">
                <span className={`flex h-11 w-11 items-center justify-center rounded-full font-bold text-white ${t.color}`}>{t.initial}</span>
                <figcaption>
                  <p className="font-bold text-slate-800 dark:text-slate-100">{t.name}</p>
                  <p className="flex text-amber-400" aria-label="Đánh giá 5 sao">
                    {[0, 1, 2, 3, 4].map((i) => <Star key={i} className="h-4 w-4 fill-current" />)}
                  </p>
                </figcaption>
              </div>
              <blockquote className="mt-3 text-sm text-slate-600 dark:text-slate-300">“{t.text}”</blockquote>
            </figure>
          ))}
        </div>
        <div className="mt-10 flex flex-wrap items-center justify-center gap-2 text-xs text-slate-500 dark:text-slate-400">
          <ShieldCheck className="h-4 w-4 text-emerald-500" />
          <span>Chỉ sao lưu nội dung bạn sở hữu hoặc được phép lưu trữ.</span>
          <Zap className="h-4 w-4 text-emerald-500" />
          <span>Chạy trên trình duyệt — không cần cài đặt.</span>
          <CloudUpload className="h-4 w-4 text-emerald-500" />
          <span>Video mới và buổi live được ghi nhận vào thư viện của riêng tài khoản bạn.</span>
        </div>
      </section>
    </div>
  );
}
