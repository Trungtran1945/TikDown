import { useState } from "react";
import type { FormEvent } from "react";
import { Link } from "react-router-dom";
import { HardDrive, KeyRound, MonitorPlay, Save, ShieldCheck, UserRound } from "lucide-react";
import { api } from "../lib/api";
import { useAuth } from "../lib/auth";
import { btnPrimary, inputCls, useToast } from "../components/ui";
import { formatBytes, formatDate } from "../lib/format";

export default function ProfilePage() {
  const { user, subscription, refresh } = useAuth();
  const toast = useToast();
  const [info, setInfo] = useState({
    fullname: user?.fullname ?? "", email: user?.email ?? "",
    phone: user?.phone ?? "", address: user?.address ?? "",
  });
  const [pw, setPw] = useState({ current: "", next: "", confirm: "" });
  const [busyInfo, setBusyInfo] = useState(false);
  const [busyPw, setBusyPw] = useState(false);

  if (!user) return null;

  const saveInfo = async (e: FormEvent) => {
    e.preventDefault();
    setBusyInfo(true);
    try {
      await api.patch("/api/auth/me", info);
      await refresh();
      setInfo((f) => ({ ...f }));
      toast("Đã lưu thông tin cá nhân.", "success");
    } catch (err) {
      toast(err instanceof Error ? err.message : "Lưu thông tin thất bại.", "error");
    } finally {
      setBusyInfo(false);
    }
  };

  const changePassword = async (e: FormEvent) => {
    e.preventDefault();
    if (pw.next.length < 6) {
      toast("Mật khẩu mới cần ít nhất 6 ký tự.", "error");
      return;
    }
    if (pw.next !== pw.confirm) {
      toast("Mật khẩu xác nhận không khớp.", "error");
      return;
    }
    setBusyPw(true);
    try {
      await api.post("/api/auth/change-password", {
        current_password: pw.current, new_password: pw.next,
      });
      setPw({ current: "", next: "", confirm: "" });
      toast("Đã đổi mật khẩu thành công.", "success");
    } catch (err) {
      toast(err instanceof Error ? err.message : "Đổi mật khẩu thất bại.", "error");
    } finally {
      setBusyPw(false);
    }
  };

  const usedGb = subscription ? subscription.storage_used_bytes / 1024 ** 3 : 0;
  const totalGb = subscription?.storage_gb ?? 10;
  const pct = totalGb > 0 ? Math.min(100, Math.round((usedGb / totalGb) * 1000) / 10) : 0;
  const chPct = subscription?.unlimited ? 0
    : subscription && subscription.max_channels > 0
      ? Math.min(100, Math.round((subscription.channels_used / subscription.max_channels) * 100)) : 0;
  const storagePctShown = subscription?.unlimited ? 0 : pct;

  return (
    <div className="animate-fadeIn py-8">
      <h1 className="flex items-center gap-2 text-2xl font-extrabold text-slate-800 dark:text-slate-100">
        <UserRound className="h-7 w-7 text-emerald-500" /> Hồ sơ của tôi
      </h1>
      <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
        @{user.username}{user.role === "admin" ? " · Tài khoản quản trị viên" : ""} · Tham gia {formatDate(user.created_at)}
      </p>

      <div className="mt-6 grid gap-6 lg:grid-cols-[1.35fr_1fr]">
        <div className="space-y-6">
          <form onSubmit={saveInfo} className="rounded-2xl bg-white p-6 shadow dark:bg-slate-800">
            <h2 className="font-extrabold text-slate-800 dark:text-slate-100">Thông tin cá nhân</h2>
            <div className="mt-4 grid gap-4 sm:grid-cols-2">
              <div>
                <label htmlFor="pf-fullname" className="mb-1.5 block text-sm font-medium text-slate-700 dark:text-slate-200">Họ và tên</label>
                <input id="pf-fullname" value={info.fullname} onChange={(e) => setInfo({ ...info, fullname: e.target.value })} className={inputCls} placeholder="Họ và tên của bạn" />
              </div>
              <div>
                <label htmlFor="pf-email" className="mb-1.5 block text-sm font-medium text-slate-700 dark:text-slate-200">Email</label>
                <input id="pf-email" type="email" value={info.email} onChange={(e) => setInfo({ ...info, email: e.target.value })} className={inputCls} placeholder="ban@example.com" />
              </div>
              <div>
                <label htmlFor="pf-phone" className="mb-1.5 block text-sm font-medium text-slate-700 dark:text-slate-200">Số điện thoại</label>
                <input id="pf-phone" value={info.phone} onChange={(e) => setInfo({ ...info, phone: e.target.value })} className={inputCls} placeholder="09xx xxx xxx" />
              </div>
              <div>
                <label htmlFor="pf-address" className="mb-1.5 block text-sm font-medium text-slate-700 dark:text-slate-200">Địa chỉ</label>
                <input id="pf-address" value={info.address} onChange={(e) => setInfo({ ...info, address: e.target.value })} className={inputCls} placeholder="Tỉnh/Thành phố" />
              </div>
            </div>
            <button type="submit" disabled={busyInfo} className={`${btnPrimary} mt-5`}>
              <Save className="h-4 w-4" /> {busyInfo ? "Đang lưu..." : "Lưu thông tin"}
            </button>
          </form>

          <form onSubmit={changePassword} className="rounded-2xl bg-white p-6 shadow dark:bg-slate-800">
            <h2 className="flex items-center gap-2 font-extrabold text-slate-800 dark:text-slate-100">
              <KeyRound className="h-5 w-5 text-emerald-500" /> Đổi mật khẩu
            </h2>
            <div className="mt-4 grid gap-4 sm:grid-cols-3">
              <div>
                <label htmlFor="cp-current" className="mb-1.5 block text-sm font-medium text-slate-700 dark:text-slate-200">Mật khẩu hiện tại</label>
                <input id="cp-current" type="password" required value={pw.current} onChange={(e) => setPw({ ...pw, current: e.target.value })} autoComplete="current-password" className={inputCls} />
              </div>
              <div>
                <label htmlFor="cp-next" className="mb-1.5 block text-sm font-medium text-slate-700 dark:text-slate-200">Mật khẩu mới</label>
                <input id="cp-next" type="password" required value={pw.next} onChange={(e) => setPw({ ...pw, next: e.target.value })} autoComplete="new-password" className={inputCls} placeholder="Tối thiểu 6 ký tự" />
              </div>
              <div>
                <label htmlFor="cp-confirm" className="mb-1.5 block text-sm font-medium text-slate-700 dark:text-slate-200">Xác nhận mật khẩu mới</label>
                <input id="cp-confirm" type="password" required value={pw.confirm} onChange={(e) => setPw({ ...pw, confirm: e.target.value })} autoComplete="new-password" className={inputCls} />
              </div>
            </div>
            <button type="submit" disabled={busyPw} className={`${btnPrimary} mt-5`}>
              <KeyRound className="h-4 w-4" /> {busyPw ? "Đang đổi..." : "Đổi mật khẩu"}
            </button>
          </form>
        </div>

        <div className="space-y-6">
          <section className="rounded-2xl bg-white p-6 shadow dark:bg-slate-800" aria-label="Gói hiện tại">
            <div className="flex items-center justify-between gap-3">
              <h2 className="font-extrabold text-slate-800 dark:text-slate-100">Gói hiện tại</h2>
              <span className="rounded-full bg-emerald-100 px-3 py-1 text-sm font-bold text-emerald-700 dark:bg-emerald-950 dark:text-emerald-300">
                {subscription?.plan?.name ?? "Miễn phí"}
              </span>
            </div>
            <p className="mt-2 text-sm text-slate-500 dark:text-slate-400">
              {subscription?.unlimited
                ? "Chế độ local đã mở khóa toàn bộ: không giới hạn kênh và dung lượng, không cần nâng cấp."
                : subscription?.ends_at ? `Có hiệu lực đến ${formatDate(subscription.ends_at)}` : "Gói miễn phí — không hết hạn"}
            </p>
            <div className="mt-5">
              <p className="flex items-center gap-2 text-sm font-medium text-slate-700 dark:text-slate-200">
                <MonitorPlay className="h-4 w-4 text-emerald-500" />
                {subscription?.unlimited
                  ? `Kênh: ${subscription?.channels_used ?? 0} kênh · Không giới hạn`
                  : `Kênh: ${subscription?.channels_used ?? 0} / ${subscription?.max_channels ?? 1}`}
              </p>
              <div className="mt-1.5 h-2.5 overflow-hidden rounded-full bg-slate-200 dark:bg-slate-700">
                <div className="h-full rounded-full bg-emerald-500 transition-all" style={{ width: `${chPct}%` }} />
              </div>
            </div>
            <div className="mt-5">
              <p className="flex items-center gap-2 text-sm font-medium text-slate-700 dark:text-slate-200">
                <HardDrive className="h-4 w-4 text-emerald-500" />
                {subscription?.unlimited
                  ? `Dung lượng đã dùng: ${usedGb.toFixed(2)} GB · Không giới hạn`
                  : `Dung lượng: ${usedGb.toFixed(2)} / ${totalGb} GB`}
              </p>
              <div className="mt-1.5 h-2.5 overflow-hidden rounded-full bg-slate-200 dark:bg-slate-700">
                <div className="h-full rounded-full bg-blue-500 transition-all" style={{ width: `${storagePctShown}%` }} />
              </div>
              <p className="mt-1 text-xs text-slate-400">Đã dùng {subscription ? formatBytes(subscription.storage_used_bytes) : "0 B"} theo dung lượng file ghi nhận được.</p>
            </div>
            <Link to="/upgrade" className={`${btnPrimary} mt-6 w-full`}>
              {subscription?.unlimited ? "Xem trang gói dịch vụ (tham khảo)" : "Nâng cấp / mua thêm dung lượng"}
            </Link>
          </section>

          <section className="rounded-2xl bg-white p-6 shadow dark:bg-slate-800">
            <h2 className="flex items-center gap-2 font-extrabold text-slate-800 dark:text-slate-100">
              <ShieldCheck className="h-5 w-5 text-emerald-500" /> Bảo mật &amp; quyền riêng tư
            </h2>
            <ul className="mt-3 space-y-2 text-sm text-slate-600 dark:text-slate-300">
              <li>• Mật khẩu được băm một chiều; phiên đăng nhập hết hạn tự động sau 7 ngày.</li>
              <li>• Mỗi tài khoản chỉ thấy kênh, video, live và đơn hàng của chính mình.</li>
              <li>• Muốn xóa toàn bộ tài khoản và dữ liệu, hãy gửi yêu cầu qua trang Hỗ trợ — admin sẽ xử lý và xác nhận.</li>
            </ul>
            <Link to="/support" className="mt-4 inline-block font-semibold text-emerald-600 hover:underline dark:text-emerald-400">
              Liên hệ quản trị viên →
            </Link>
          </section>
        </div>
      </div>
    </div>
  );
}
