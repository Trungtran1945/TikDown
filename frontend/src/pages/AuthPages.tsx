import { useState } from "react";
import type { FormEvent } from "react";
import { Link, useNavigate } from "react-router-dom";
import { Eye, EyeOff, Lock, UserRound, Zap } from "lucide-react";
import { api } from "../lib/api";
import { useAuth } from "../lib/auth";
import { btnPrimary, inputCls, useToast } from "../components/ui";

function AuthShell({ title, children, footer }: { title: string; children: React.ReactNode; footer: React.ReactNode }) {
  return (
    <div className="animate-fadeIn mx-auto flex max-w-md flex-col px-2 py-10">
      <div className="rounded-3xl bg-white p-7 shadow-xl dark:bg-slate-800">
        <div className="mb-5 flex items-center justify-center gap-2">
          <Zap className="h-8 w-8 text-emerald-500" />
          <span className="text-xl font-extrabold text-slate-800 dark:text-slate-100">{title}</span>
        </div>
        {children}
        <div className="mt-5 text-center text-sm text-slate-500 dark:text-slate-400">{footer}</div>
      </div>
    </div>
  );
}

function PasswordField({
  id, label, value, onChange, autoComplete, placeholder,
}: {
  id: string; label: string; value: string;
  onChange: (v: string) => void; autoComplete: string; placeholder?: string;
}) {
  const [show, setShow] = useState(false);
  return (
    <div>
      <label htmlFor={id} className="mb-1.5 block text-sm font-medium text-slate-700 dark:text-slate-200">{label}</label>
      <div className="relative">
        <Lock className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-slate-400" />
        <input
          id={id} type={show ? "text" : "password"} value={value} required
          onChange={(e) => onChange(e.target.value)} autoComplete={autoComplete}
          placeholder={placeholder ?? "Nhập mật khẩu"}
          className="w-full rounded-xl border-2 border-slate-200 py-2.5 pr-11 pl-10 outline-none transition focus:border-emerald-500 focus:ring-2 focus:ring-emerald-100 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100 dark:focus:ring-emerald-900/40"
        />
        <button type="button" onClick={() => setShow((v) => !v)} aria-label={show ? "Ẩn mật khẩu" : "Hiện mật khẩu"}
          className="absolute top-1/2 right-3 -translate-y-1/2 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200">
          {show ? <EyeOff className="h-5 w-5" /> : <Eye className="h-5 w-5" />}
        </button>
      </div>
    </div>
  );
}

export function LoginPage() {
  const { login } = useAuth();
  const toast = useToast();
  const navigate = useNavigate();
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [remember, setRemember] = useState(true);
  const [busy, setBusy] = useState(false);
  const [forgotOpen, setForgotOpen] = useState(false);
  const [fstep, setFstep] = useState<"request" | "reset">("request");
  const [fu, setFu] = useState({ username: "", code: "", newPassword: "" });
  const [fdevCode, setFdevCode] = useState("");
  const [fbusy, setFbusy] = useState(false);

  const requestResetCode = async (e: FormEvent) => {
    e.preventDefault();
    setFbusy(true);
    try {
      const res = await api.post<{ message: string; dev_code: string | null }>(
        "/api/auth/forgot-password", { username: fu.username.trim() });
      if (res.dev_code) {
        setFdevCode(res.dev_code);
        setFu((f) => ({ ...f, code: res.dev_code as string }));
        toast("Đã cấp mã đặt lại mật khẩu (chế độ local — mã hiển thị bên dưới).", "success");
        setFstep("reset");
      } else {
        toast(res.message || "Đã cấp mã xác nhận.", "info");
      }
    } catch (err) {
      toast(err instanceof Error ? err.message : "Không cấp được mã.", "error");
    } finally {
      setFbusy(false);
    }
  };

  const submitReset = async (e: FormEvent) => {
    e.preventDefault();
    setFbusy(true);
    try {
      const res = await api.post<{ message: string }>("/api/auth/reset-password", {
        username: fu.username.trim(), code: fu.code.trim(), new_password: fu.newPassword,
      });
      toast(res.message || "Đã đặt lại mật khẩu.", "success");
      setForgotOpen(false);
      setFstep("request");
      setUsername(fu.username.trim());
      setPassword("");
      setFu({ username: "", code: "", newPassword: "" });
      setFdevCode("");
    } catch (err) {
      toast(err instanceof Error ? err.message : "Đặt lại mật khẩu thất bại.", "error");
    } finally {
      setFbusy(false);
    }
  };

  const onSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true);
    try {
      await login(username.trim(), password, remember);
      toast("Đăng nhập thành công.", "success");
      navigate("/channels");
    } catch (err) {
      toast(err instanceof Error ? err.message : "Đăng nhập thất bại.", "error");
    } finally {
      setBusy(false);
    }
  };

  return (
    <AuthShell
      title="Đăng nhập vào tài khoản"
      footer={<>Hoặc <Link to="/register" className="font-semibold text-emerald-600 hover:underline dark:text-emerald-400">đăng ký tài khoản mới</Link></>}
    >
      <form onSubmit={onSubmit} className="space-y-4">
        <div>
          <label htmlFor="login-username" className="mb-1.5 block text-sm font-medium text-slate-700 dark:text-slate-200">Tên đăng nhập</label>
          <div className="relative">
            <UserRound className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input id="login-username" value={username} required autoComplete="username"
              onChange={(e) => setUsername(e.target.value)} placeholder="Nhập tên đăng nhập"
              className="w-full rounded-xl border-2 border-slate-200 py-2.5 pr-4 pl-10 outline-none transition focus:border-emerald-500 focus:ring-2 focus:ring-emerald-100 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100 dark:focus:ring-emerald-900/40" />
          </div>
        </div>
        <PasswordField id="login-password" label="Mật khẩu" value={password} onChange={setPassword} autoComplete="current-password" />
        <div className="flex items-center justify-between text-sm">
          <label className="flex cursor-pointer items-center gap-2 text-slate-600 dark:text-slate-300">
            <input type="checkbox" checked={remember} onChange={(e) => setRemember(e.target.checked)}
              className="h-4 w-4 rounded border-slate-300 accent-emerald-500" />
            Ghi nhớ đăng nhập
          </label>
          <button type="button"
            onClick={() => { setForgotOpen((v) => !v); setFstep("request"); }}
            className="font-medium text-emerald-600 hover:underline dark:text-emerald-400">
            Quên mật khẩu?
          </button>
        </div>
        <button type="submit" disabled={busy} className={`${btnPrimary} w-full py-3`}>
          {busy ? "Đang đăng nhập..." : "Đăng nhập"}
        </button>
      </form>
      {forgotOpen && (
        <div className="animate-fadeIn mt-4 rounded-xl border border-emerald-200 bg-emerald-50/70 p-4 dark:border-emerald-900 dark:bg-emerald-950/30">
          {fstep === "request" ? (
            <form onSubmit={requestResetCode} className="space-y-3">
              <p className="text-sm font-semibold text-slate-800 dark:text-slate-100">Đặt lại mật khẩu</p>
              <p className="text-xs text-slate-500 dark:text-slate-400">Nhập tên đăng nhập hoặc email của tài khoản, hệ thống sẽ cấp mã xác nhận 6 số (hiệu lực 15 phút).</p>
              <input value={fu.username} required onChange={(e) => setFu((f) => ({ ...f, username: e.target.value }))}
                placeholder="Tên đăng nhập hoặc email" aria-label="Tên đăng nhập hoặc email để lấy mã"
                className={inputCls} />
              <button type="submit" disabled={fbusy} className={`${btnPrimary} w-full`}>
                {fbusy ? "Đang cấp mã..." : "Cấp mã xác nhận"}
              </button>
            </form>
          ) : (
            <form onSubmit={submitReset} className="space-y-3">
              <p className="text-sm font-semibold text-slate-800 dark:text-slate-100">Nhập mã xác nhận và mật khẩu mới</p>
              {fdevCode && (
                <p className="rounded-lg bg-white px-3 py-2 text-sm text-slate-700 dark:bg-slate-800 dark:text-slate-200">
                  Chế độ local — mã của bạn: <b className="font-mono text-emerald-700 dark:text-emerald-300">{fdevCode}</b>
                </p>
              )}
              <input value={fu.code} required inputMode="numeric" onChange={(e) => setFu((f) => ({ ...f, code: e.target.value }))}
                placeholder="Mã xác nhận 6 số" aria-label="Mã xác nhận" className={inputCls} />
              <input type="password" value={fu.newPassword} required minLength={6}
                onChange={(e) => setFu((f) => ({ ...f, newPassword: e.target.value }))}
                placeholder="Mật khẩu mới (tối thiểu 6 ký tự)" aria-label="Mật khẩu mới" className={inputCls} />
              <button type="submit" disabled={fbusy} className={`${btnPrimary} w-full`}>
                {fbusy ? "Đang đặt lại..." : "Đặt lại mật khẩu"}
              </button>
              <button type="button" onClick={() => setFstep("request")} className="w-full text-center text-xs font-medium text-slate-500 hover:underline dark:text-slate-400">
                Dùng tài khoản khác / cấp lại mã
              </button>
            </form>
          )}
        </div>
      )}
      <div className="mt-5 rounded-xl bg-slate-50 px-4 py-3 text-xs text-slate-500 dark:bg-slate-900 dark:text-slate-400">
        Tài khoản dùng thử sẵn có: <b className="text-slate-700 dark:text-slate-200">demo / Demo@123</b> và quản trị{" "}
        <b className="text-slate-700 dark:text-slate-200">admin / Admin@123</b> (đổi mật khẩu sau khi triển khai thật).
      </div>
    </AuthShell>
  );
}

export function RegisterPage() {
  const { register } = useAuth();
  const toast = useToast();
  const navigate = useNavigate();
  const [form, setForm] = useState({
    username: "", password: "", confirm: "",
    fullname: "", email: "", phone: "", address: "",
  });
  const [agree, setAgree] = useState(false);
  const [busy, setBusy] = useState(false);

  const set = (k: keyof typeof form) => (v: string) => setForm((f) => ({ ...f, [k]: v }));

  const onSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (form.password.length < 6) {
      toast("Mật khẩu cần ít nhất 6 ký tự.", "error");
      return;
    }
    if (form.password !== form.confirm) {
      toast("Mật khẩu xác nhận không khớp.", "error");
      return;
    }
    if (!agree) {
      toast("Vui lòng đọc và đồng ý với Điều khoản dịch vụ.", "error");
      return;
    }
    setBusy(true);
    try {
      await register({
        username: form.username.trim(), password: form.password,
        fullname: form.fullname.trim(), email: form.email.trim(),
        phone: form.phone.trim(), address: form.address.trim(),
      });
      toast("Đăng ký thành công — tài khoản đã được kích hoạt gói Miễn phí.", "success");
      navigate("/channels");
    } catch (err) {
      toast(err instanceof Error ? err.message : "Đăng ký thất bại.", "error");
    } finally {
      setBusy(false);
    }
  };

  return (
    <AuthShell
      title="Đăng ký tài khoản mới"
      footer={<>Hoặc <Link to="/login" className="font-semibold text-emerald-600 hover:underline dark:text-emerald-400">đăng nhập nếu đã có tài khoản</Link></>}
    >
      <form onSubmit={onSubmit} className="space-y-4">
        <div>
          <label htmlFor="reg-username" className="mb-1.5 block text-sm font-medium text-slate-700 dark:text-slate-200">Tên đăng nhập</label>
          <input id="reg-username" value={form.username} required autoComplete="username"
            onChange={(e) => set("username")(e.target.value)} placeholder="Ví dụ: nguoidung01"
            pattern="[A-Za-z0-9_.\-]{3,32}" title="Chỉ chữ, số và . _ - — không dấu, không khoảng trắng (3-32 ký tự)"
            className={inputCls} />
          <p className="mt-1 text-xs text-slate-400">Chỉ chữ, số và . _ - — không dấu, không khoảng trắng.</p>
        </div>
        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label htmlFor="reg-fullname" className="mb-1.5 block text-sm font-medium text-slate-700 dark:text-slate-200">Họ và tên <span className="text-slate-400">(không bắt buộc)</span></label>
            <input id="reg-fullname" value={form.fullname} onChange={(e) => set("fullname")(e.target.value)}
              autoComplete="name" placeholder="Nguyễn Văn A" className={inputCls} />
          </div>
          <div>
            <label htmlFor="reg-email" className="mb-1.5 block text-sm font-medium text-slate-700 dark:text-slate-200">Email <span className="text-slate-400">(không bắt buộc)</span></label>
            <input id="reg-email" type="email" value={form.email} onChange={(e) => set("email")(e.target.value)}
              autoComplete="email" placeholder="ban@example.com" className={inputCls} />
          </div>
          <div>
            <label htmlFor="reg-phone" className="mb-1.5 block text-sm font-medium text-slate-700 dark:text-slate-200">Số điện thoại <span className="text-slate-400">(không bắt buộc)</span></label>
            <input id="reg-phone" value={form.phone} onChange={(e) => set("phone")(e.target.value)}
              autoComplete="tel" placeholder="09xx xxx xxx" className={inputCls} />
          </div>
          <div>
            <label htmlFor="reg-address" className="mb-1.5 block text-sm font-medium text-slate-700 dark:text-slate-200">Địa chỉ <span className="text-slate-400">(không bắt buộc)</span></label>
            <input id="reg-address" value={form.address} onChange={(e) => set("address")(e.target.value)}
              autoComplete="street-address" placeholder="Tỉnh/Thành phố" className={inputCls} />
          </div>
        </div>
        <PasswordField id="reg-password" label="Mật khẩu" value={form.password} onChange={set("password")} autoComplete="new-password" placeholder="Tối thiểu 6 ký tự" />
        <PasswordField id="reg-confirm" label="Xác nhận mật khẩu" value={form.confirm} onChange={set("confirm")} autoComplete="new-password" placeholder="Nhập lại mật khẩu" />
        <label className="flex cursor-pointer items-start gap-2 text-sm text-slate-600 dark:text-slate-300">
          <input type="checkbox" checked={agree} onChange={(e) => setAgree(e.target.checked)}
            className="mt-0.5 h-4 w-4 shrink-0 rounded border-slate-300 accent-emerald-500" />
          <span>
            Tôi đã đọc và đồng ý với <Link to="/terms" className="font-semibold text-emerald-600 hover:underline dark:text-emerald-400">Điều khoản dịch vụ</Link>,{" "}
            <Link to="/privacy-policy" className="font-semibold text-emerald-600 hover:underline dark:text-emerald-400">Chính sách bảo mật</Link> và{" "}
            <Link to="/disclaimer" className="font-semibold text-emerald-600 hover:underline dark:text-emerald-400">Tuyên bố miễn trừ</Link>.
            Tôi cam kết chỉ dùng TikDou để sao lưu nội dung của chính mình hoặc nội dung mà tôi được phép sao lưu,
            và tự chịu trách nhiệm pháp lý về việc đó.
          </span>
        </label>
        <button type="submit" disabled={busy || !agree} className={`${btnPrimary} w-full py-3`}>
          {busy ? "Đang đăng ký..." : "Đăng ký"}
        </button>
      </form>
    </AuthShell>
  );
}
