import { useEffect, useState } from "react";
import { Link, NavLink, Outlet, useNavigate } from "react-router-dom";
import {
  ChevronDown, CreditCard, Home, LayoutDashboard, LogOut, Menu, MessageCircle,
  MonitorPlay, Moon, ShieldCheck, Sun, UserRound, Video, X, Zap,
} from "lucide-react";
import { api } from "../lib/api";
import { useAuth } from "../lib/auth";
import { useToast } from "./ui";
import { initials } from "../lib/format";

function useTheme() {
  const [dark, setDark] = useState(() =>
    typeof document !== "undefined" ? document.documentElement.classList.contains("dark") : false);
  const toggle = () => {
    const next = !dark;
    setDark(next);
    document.documentElement.classList.toggle("dark", next);
    try {
      localStorage.setItem("tikdou-theme", next ? "dark" : "light");
    } catch {
      /* bỏ qua */
    }
  };
  return { dark, toggle };
}

function SupportFab() {
  const { user } = useAuth();
  const navigate = useNavigate();
  const [unread, setUnread] = useState(0);

  useEffect(() => {
    if (!user) {
      setUnread(0);
      return;
    }
    let alive = true;
    const load = async () => {
      try {
        const r = await api.get<{ unread: number }>("/api/support/unread");
        if (alive) setUnread(r.unread);
      } catch {
        /* bỏ qua */
      }
    };
    void load();
    const t = window.setInterval(load, 20000);
    return () => {
      alive = false;
      window.clearInterval(t);
    };
  }, [user]);

  if (!user) return null;
  return (
    <button
      type="button"
      onClick={() => navigate("/support")}
      aria-label="Liên hệ hỗ trợ"
      title="Liên hệ hỗ trợ"
      className="fixed right-5 bottom-5 z-50 flex h-14 w-14 items-center justify-center rounded-full bg-emerald-600 text-white shadow-xl transition hover:scale-105 hover:bg-emerald-700"
    >
      <MessageCircle className="h-6 w-6" />
      {unread > 0 && (
        <span className="absolute -top-1 -right-1 flex h-6 min-w-6 items-center justify-center rounded-full bg-red-600 px-1 text-xs font-bold text-white">
          {unread > 99 ? "99+" : unread}
        </span>
      )}
    </button>
  );
}

export default function Layout() {
  const { user, logout } = useAuth();
  const { dark, toggle } = useTheme();
  const toast = useToast();
  const navigate = useNavigate();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [userMenuOpen, setUserMenuOpen] = useState(false);

  const navCls = ({ isActive }: { isActive: boolean }) =>
    `relative flex items-center gap-2 px-3 py-4 text-gray-700 transition hover:text-emerald-600 dark:text-slate-200 dark:hover:text-emerald-400 ${
      isActive ? "font-semibold text-emerald-600 dark:text-emerald-400" : ""
    }`;

  const handleLogout = async () => {
    await logout();
    setUserMenuOpen(false);
    setMobileOpen(false);
    toast("Đã đăng xuất.", "success");
    navigate("/");
  };

  return (
    <div className="flex min-h-screen flex-col bg-slate-100 text-slate-900 dark:bg-slate-950 dark:text-slate-100">
      <nav className="sticky top-0 z-50 bg-white shadow-lg dark:bg-slate-900" aria-label="Điều hướng chính">
        <div className="mx-auto max-w-6xl px-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-6">
              <Link to="/" className="flex items-center px-2 py-4" aria-label="TikDou — Trang chủ">
                <Zap className="h-8 w-8 text-emerald-500" />
                <span className="ml-2 text-lg font-bold text-gray-700 dark:text-slate-100">TikDou</span>
              </Link>
              <div className="hidden items-center md:flex">
                <NavLink to="/" end className={navCls}>
                  <Home className="h-5 w-5" /> <span>Trang chủ</span>
                </NavLink>
                <NavLink to="/channels" className={navCls}>
                  <MonitorPlay className="h-5 w-5" /> <span>Quản lý kênh</span>
                </NavLink>
                <NavLink to="/upgrade" className={navCls}>
                  <CreditCard className="h-5 w-5" /> <span>Nâng cấp</span>
                </NavLink>
              </div>
            </div>

            <div className="hidden items-center gap-3 md:flex">
              <button
                type="button"
                onClick={toggle}
                title="Chuyển giao diện sáng/tối"
                aria-label="Chuyển giao diện sáng/tối"
                className="flex h-10 w-10 items-center justify-center rounded-lg bg-gray-100 text-gray-600 transition hover:bg-gray-200 dark:bg-slate-800 dark:text-slate-300 dark:hover:bg-slate-700"
              >
                {dark ? <Sun className="h-5 w-5" /> : <Moon className="h-5 w-5" />}
              </button>
              {user ? (
                <div className="relative">
                  <button
                    type="button"
                    onClick={() => setUserMenuOpen((v) => !v)}
                    className="flex items-center gap-2 rounded-xl bg-emerald-50 py-1.5 pr-3 pl-1.5 font-medium text-emerald-800 transition hover:bg-emerald-100 dark:bg-emerald-950 dark:text-emerald-200 dark:hover:bg-emerald-900"
                    aria-haspopup="menu"
                    aria-expanded={userMenuOpen}
                  >
                    <span className="flex h-8 w-8 items-center justify-center rounded-full bg-emerald-500 text-sm font-bold text-white">
                      {initials(user.fullname || user.username)}
                    </span>
                    <span className="max-w-36 truncate">{user.fullname || user.username}</span>
                    <ChevronDown className="h-4 w-4" />
                  </button>
                  {userMenuOpen && (
                    <div className="absolute right-0 z-50 mt-2 w-56 overflow-hidden rounded-xl border border-slate-200 bg-white shadow-xl dark:border-slate-700 dark:bg-slate-800" role="menu">
                      <div className="border-b border-slate-100 px-4 py-3 dark:border-slate-700">
                        <p className="truncate font-semibold">{user.fullname || user.username}</p>
                        <p className="truncate text-xs text-slate-500 dark:text-slate-400">@{user.username}{user.role === "admin" ? " · Quản trị viên" : ""}</p>
                      </div>
                      <Link to="/profile" onClick={() => setUserMenuOpen(false)} className="flex items-center gap-2 px-4 py-2.5 text-sm hover:bg-slate-50 dark:hover:bg-slate-700"><UserRound className="h-4 w-4" /> Hồ sơ của tôi</Link>
                      <Link to="/videos" onClick={() => setUserMenuOpen(false)} className="flex items-center gap-2 px-4 py-2.5 text-sm hover:bg-slate-50 dark:hover:bg-slate-700"><Video className="h-4 w-4" /> Thư viện video</Link>
                      <Link to="/lives" onClick={() => setUserMenuOpen(false)} className="flex items-center gap-2 px-4 py-2.5 text-sm hover:bg-slate-50 dark:hover:bg-slate-700"><MonitorPlay className="h-4 w-4" /> Thư viện livestream</Link>
                      <Link to="/support" onClick={() => setUserMenuOpen(false)} className="flex items-center gap-2 px-4 py-2.5 text-sm hover:bg-slate-50 dark:hover:bg-slate-700"><MessageCircle className="h-4 w-4" /> Liên hệ hỗ trợ</Link>
                      {user.role === "admin" && (
                        <Link to="/admin" onClick={() => setUserMenuOpen(false)} className="flex items-center gap-2 px-4 py-2.5 text-sm hover:bg-slate-50 dark:hover:bg-slate-700"><ShieldCheck className="h-4 w-4" /> Trang quản trị</Link>
                      )}
                      <button type="button" onClick={handleLogout} className="flex w-full items-center gap-2 px-4 py-2.5 text-left text-sm text-red-600 hover:bg-red-50 dark:hover:bg-red-950/40">
                        <LogOut className="h-4 w-4" /> Đăng xuất
                      </button>
                    </div>
                  )}
                </div>
              ) : (
                <>
                  <Link to="/login" className="rounded-lg bg-emerald-500 px-4 py-2 font-medium text-white transition hover:bg-emerald-600">Đăng nhập</Link>
                  <Link to="/register" className="rounded-lg bg-blue-500 px-4 py-2 font-medium text-white transition hover:bg-blue-600">Đăng ký</Link>
                </>
              )}
            </div>

            <div className="flex items-center md:hidden">
              <button
                type="button"
                className="p-2"
                aria-label="Mở menu"
                aria-expanded={mobileOpen}
                onClick={() => setMobileOpen((v) => !v)}
              >
                {mobileOpen ? <X className="h-6 w-6" /> : <Menu className="h-6 w-6" />}
              </button>
            </div>
          </div>
        </div>

        {mobileOpen && (
          <div className="border-t border-slate-100 md:hidden dark:border-slate-800">
            <button type="button" onClick={toggle} className="flex w-full items-center gap-2 px-4 py-3 text-left text-sm hover:bg-slate-50 dark:hover:bg-slate-800">
              {dark ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />} Giao diện sáng/tối
            </button>
            <Link to="/" onClick={() => setMobileOpen(false)} className="block px-4 py-3 text-sm hover:bg-slate-50 dark:hover:bg-slate-800">Trang chủ</Link>
            <Link to="/channels" onClick={() => setMobileOpen(false)} className="block px-4 py-3 text-sm hover:bg-slate-50 dark:hover:bg-slate-800">Quản lý kênh</Link>
            <Link to="/upgrade" onClick={() => setMobileOpen(false)} className="block px-4 py-3 text-sm hover:bg-slate-50 dark:hover:bg-slate-800">Nâng cấp</Link>
            {user ? (
              <>
                <Link to="/videos" onClick={() => setMobileOpen(false)} className="block px-4 py-3 text-sm hover:bg-slate-50 dark:hover:bg-slate-800">Thư viện video</Link>
                <Link to="/lives" onClick={() => setMobileOpen(false)} className="block px-4 py-3 text-sm hover:bg-slate-50 dark:hover:bg-slate-800">Thư viện livestream</Link>
                <Link to="/profile" onClick={() => setMobileOpen(false)} className="block px-4 py-3 text-sm hover:bg-slate-50 dark:hover:bg-slate-800">Hồ sơ</Link>
                <Link to="/support" onClick={() => setMobileOpen(false)} className="block px-4 py-3 text-sm hover:bg-slate-50 dark:hover:bg-slate-800">Hỗ trợ</Link>
                {user.role === "admin" && (
                  <Link to="/admin" onClick={() => setMobileOpen(false)} className="flex items-center gap-2 px-4 py-3 text-sm hover:bg-slate-50 dark:hover:bg-slate-800"><LayoutDashboard className="h-4 w-4" /> Quản trị</Link>
                )}
                <button type="button" onClick={handleLogout} className="block w-full px-4 py-3 text-left text-sm text-red-600 hover:bg-red-50 dark:hover:bg-red-950/40">Đăng xuất</button>
              </>
            ) : (
              <>
                <Link to="/login" onClick={() => setMobileOpen(false)} className="block px-4 py-3 text-sm hover:bg-slate-50 dark:hover:bg-slate-800">Đăng nhập</Link>
                <Link to="/register" onClick={() => setMobileOpen(false)} className="block px-4 py-3 text-sm hover:bg-slate-50 dark:hover:bg-slate-800">Đăng ký</Link>
              </>
            )}
          </div>
        )}
      </nav>

      <main className="mx-auto w-full max-w-6xl flex-grow px-4">
        <Outlet />
      </main>

      <footer className="mt-14 border-t border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900">
        <div className="mx-auto max-w-6xl px-4 py-8">
          <div className="flex flex-wrap items-center gap-x-5 gap-y-2 text-sm">
            <Link to="/" className="flex items-center gap-1.5 font-bold text-slate-700 dark:text-slate-100">
              <Zap className="h-5 w-5 text-emerald-500" /> TikDou
            </Link>
            <Link to="/terms" className="text-slate-600 hover:text-emerald-600 dark:text-slate-300">Điều khoản dịch vụ</Link>
            <Link to="/privacy-policy" className="text-slate-600 hover:text-emerald-600 dark:text-slate-300">Chính sách bảo mật</Link>
            <Link to="/disclaimer" className="text-slate-600 hover:text-emerald-600 dark:text-slate-300">Tuyên bố miễn trừ</Link>
            <Link to="/copyright" className="text-slate-600 hover:text-emerald-600 dark:text-slate-300">Báo vi phạm bản quyền</Link>
            <a href="https://yylives.site" target="_blank" rel="noopener noreferrer" className="text-slate-600 hover:text-emerald-600 dark:text-slate-300">YYLive — lưu live kênh YY</a>
            <a href="https://xhslives.site" target="_blank" rel="noopener noreferrer" className="text-slate-600 hover:text-emerald-600 dark:text-slate-300">XHSLive — lưu live kênh Xiaohongshu</a>
          </div>
          <p className="mt-4 text-xs leading-relaxed text-slate-500 dark:text-slate-400">
            TikDou là dịch vụ hạ tầng lưu trữ, không liên kết với Douyin, TikTok, ByteDance hay bất kỳ nền tảng
            nào. Mọi nội dung do người dùng chủ động yêu cầu sao lưu vẫn thuộc bản quyền của chủ sở hữu hợp pháp;
            chỉ sao lưu nội dung của chính bạn hoặc nội dung bạn được phép lưu trữ.
          </p>
          <p className="mt-3 text-center text-sm text-slate-500 dark:text-slate-400">© 2024–2026 TikDou. Bảo lưu mọi quyền.</p>
        </div>
      </footer>

      <SupportFab />
    </div>
  );
}
