import { useCallback, useEffect, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import {
  BadgeCheck, Check, ChevronDown, Copy, CreditCard, HardDrive, Loader2, X,
} from "lucide-react";
import { api } from "../lib/api";
import type { Order, Plan } from "../lib/api";
import { useAuth } from "../lib/auth";
import { btnGhost, btnPrimary, Spinner, StatusBadge, useToast } from "../components/ui";
import { formatDate, formatMoney, formatShortMoney } from "../lib/format";

interface PlansData {
  plans: Plan[];
  addon_price_per_gb_month: number;
  addon_options_gb: number[];
}

type Period = 1 | 3 | 12;

function periodLabel(months: Period): string {
  return months === 1 ? "/ tháng" : months === 3 ? "/ quý (3 tháng)" : "/ năm (12 tháng)";
}

export default function UpgradePage() {
  const { user, refresh, subscription } = useAuth();
  const toast = useToast();
  const navigate = useNavigate();
  const [data, setData] = useState<PlansData | null>(null);
  const [loading, setLoading] = useState(true);
  const [period, setPeriod] = useState<Period>(1);
  const [addonGb, setAddonGb] = useState(20);
  const [order, setOrder] = useState<Order | null>(null);
  const [creating, setCreating] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const [myOrders, setMyOrders] = useState<Order[]>([]);
  const [openFaq, setOpenFaq] = useState<number | null>(0);

  const loadOrders = useCallback(async () => {
    if (!user) {
      setMyOrders([]);
      return;
    }
    try {
      setMyOrders(await api.get<Order[]>("/api/my/orders"));
    } catch {
      setMyOrders([]);
    }
  }, [user]);

  useEffect(() => {
    (async () => {
      try {
        setData(await api.get<PlansData>("/api/plans"));
      } catch (err) {
        toast(err instanceof Error ? err.message : "Không tải được bảng giá.", "error");
      } finally {
        setLoading(false);
      }
    })();
  }, [toast]);

  useEffect(() => {
    void loadOrders();
  }, [loadOrders]);

  const createOrder = async (kind: "plan" | "addon", planSlug = "", gb = 0) => {
    if (!user) {
      toast("Hãy đăng nhập hoặc đăng ký trước khi nâng cấp.", "info");
      navigate("/register");
      return;
    }
    setCreating(true);
    try {
      const created = await api.post<Order>("/api/orders", {
        kind, plan_slug: planSlug, months: period, gb,
      });
      if (created.status === "confirmed") {
        toast("Gói đã được kích hoạt.", "success");
        await refresh();
        await loadOrders();
      } else {
        setOrder(created);
      }
    } catch (err) {
      toast(err instanceof Error ? err.message : "Không tạo được đơn hàng.", "error");
    } finally {
      setCreating(false);
    }
  };

  const confirmOrder = async () => {
    if (!order) return;
    setConfirming(true);
    try {
      const done = await api.post<Order>(`/api/orders/${order.id}/confirm`, {});
      toast(done.message || "Đã xác nhận thanh toán.", "success");
      setOrder(null);
      await refresh();
      await loadOrders();
    } catch (err) {
      toast(err instanceof Error ? err.message : "Xác nhận thanh toán thất bại.", "error");
    } finally {
      setConfirming(false);
    }
  };

  const copyText = async (text: string, label: string) => {
    try {
      await navigator.clipboard.writeText(text);
      toast(`Đã sao chép ${label}.`, "success");
    } catch {
      toast("Không sao chép tự động được — hãy bôi đen rồi copy thủ công.", "error");
    }
  };

  const pendingMine = myOrders.find((o) => o.status === "pending" || o.status === "awaiting_confirm");
  const addonPrice = data ? addonGb * data.addon_price_per_gb_month * period : 0;

  const faqs = [
    {
      q: "Tuyên bố từ chối trách nhiệm",
      a: "Thông tin trên trang web này chỉ mang tính chất tham khảo và không khuyến khích tải xuống nội dung vi phạm bản quyền. Dịch vụ chỉ dành cho mục đích cá nhân với nội dung bạn có quyền tải xuống, không liên kết hoặc được chứng nhận bởi bất kỳ nền tảng truyền thông xã hội nào.",
    },
    {
      q: "Gói quý / gói năm có được hoàn tiền không?",
      a: "Tùy trường hợp. Nếu bạn tự ngừng sử dụng giữa chừng, phần thời gian còn lại không được hoàn. Nếu dịch vụ ngừng hỗ trợ tính năng chính mà không do lỗi của bạn, phần kỳ hạn không còn dùng được sẽ được hoàn theo tỉ lệ. Giá mỗi tháng ở cả ba kỳ hạn như nhau nên chọn theo tháng không thiệt hơn.",
    },
    {
      q: "Đây có phải công cụ để tải nội dung vi phạm bản quyền không?",
      a: "Không. Đây là dịch vụ lưu trữ cho nội dung bạn có quyền sao lưu. Khoản phí là phí hạ tầng kỹ thuật (vận hành, băng thông, dung lượng), không phải phí mua hay cấp phép bản quyền nội dung.",
    },
    {
      q: "Làm thế nào để nâng cấp tài khoản?",
      a: "Chọn gói phù hợp và nhấn “Nâng cấp ngay”, sau đó chuyển khoản đúng số tiền và nội dung, rồi bấm “Tôi đã chuyển khoản” để hoàn tất.",
    },
    {
      q: "Video trên kênh có tự động tải khi kênh đăng video mới không?",
      a: "Khi bạn bật tính năng tự động tải video hoặc livestream, hệ thống sẽ định kỳ kiểm tra và đồng bộ video hay buổi live mới nhất trên các kênh đã chọn.",
    },
    {
      q: "Chất lượng tải về có giống bản gốc không?",
      a: "Chất lượng của video tải về giữ nguyên như trên kênh hoặc livestream đang phát, tùy theo định dạng mà nền tảng nguồn cung cấp.",
    },
  ];

  if (loading) return <Spinner label="Đang tải bảng giá..." />;
  if (!data) {
    return (
      <div className="py-10 text-center">
        <p className="text-slate-600 dark:text-slate-300">Không tải được bảng giá. Hãy kiểm tra backend đang chạy ở cổng 8001 rồi thử lại.</p>
      </div>
    );
  }

  const paidPlans = data.plans.filter((p) => p.slug !== "free");
  const freePlan = data.plans.find((p) => p.slug === "free");

  const planCard = (p: Plan) => {
    const total = p.monthly_price * period;
    return (
      <article
        key={p.slug}
        className={`relative flex flex-col rounded-2xl bg-white p-6 shadow dark:bg-slate-800 ${
          p.is_popular ? "ring-2 ring-emerald-500" : "border border-slate-200 dark:border-slate-700"
        }`}
      >
        {p.is_popular && (
          <span className="absolute -top-3 left-1/2 -translate-x-1/2 rounded-full bg-emerald-500 px-3 py-1 text-xs font-bold text-white shadow">
            Phổ biến nhất
          </span>
        )}
        <h3 className="text-lg font-extrabold text-slate-800 dark:text-slate-100">{p.name}</h3>
        <p className="text-sm text-slate-500 dark:text-slate-400">{p.tagline}</p>
        <p className="mt-4">
          <span className="text-4xl font-bold text-slate-900 dark:text-slate-50">
            {p.monthly_price === 0 ? "0 VNĐ" : formatShortMoney(total)}
          </span>
          {p.monthly_price > 0 && (
            <span className="ml-1 text-base font-medium text-slate-500 dark:text-slate-400">
              {periodLabel(period)}
            </span>
          )}
        </p>
        {p.monthly_price > 0 && period > 1 && (
          <p className="mt-1 text-sm text-slate-400">= {formatShortMoney(p.monthly_price)} × {period} tháng</p>
        )}
        <h4 className="mt-5 text-sm font-semibold text-slate-500 dark:text-slate-400">Bao gồm:</h4>
        <ul className="mt-2 flex-1 space-y-1.5">
          {p.features.map((f) => (
            <li key={f} className="flex items-start gap-2 text-sm text-slate-700 dark:text-slate-200">
              <Check className="mt-0.5 h-4 w-4 shrink-0 text-emerald-500" /> {f}
            </li>
          ))}
        </ul>
        <button
          type="button"
          disabled={creating}
          onClick={() => void createOrder("plan", p.slug)}
          className={`mt-6 w-full ${btnPrimary}`}
        >
          {creating ? <Loader2 className="h-4 w-4 animate-spin" /> : <CreditCard className="h-4 w-4" />}
          {p.monthly_price === 0 ? "Kích hoạt ngay" : "Nâng cấp ngay"}
        </button>
      </article>
    );
  };

  return (
    <div className="animate-fadeIn py-8">
      <h1 className="text-center text-2xl font-extrabold text-slate-800 md:text-3xl dark:text-slate-100">Gói nâng cấp tài khoản</h1>
      <p className="mt-1 text-center text-slate-500 dark:text-slate-400">Chọn gói phù hợp với nhu cầu của bạn</p>

      <div className="mt-6 flex justify-center" role="group" aria-label="Chọn kỳ hạn thanh toán">
        <div className="inline-flex rounded-xl bg-white p-1 shadow dark:bg-slate-800">
          {([1, 3, 12] as Period[]).map((m) => (
            <button
              key={m} type="button" onClick={() => setPeriod(m)}
              aria-pressed={period === m}
              className={`rounded-lg px-4 py-2 text-sm font-semibold transition ${
                period === m ? "bg-emerald-500 text-white shadow" : "text-slate-600 hover:bg-slate-50 dark:text-slate-300 dark:hover:bg-slate-700"
              }`}
            >
              {m === 1 ? "Theo tháng" : m === 3 ? "Theo quý (3 tháng)" : "Theo năm (12 tháng)"}
            </button>
          ))}
        </div>
      </div>
      <p className="mt-2 text-center text-sm">
        <a href="#luu-y-ky-han" className="font-medium text-emerald-600 hover:underline dark:text-emerald-400">
          Lưu ý trước khi chọn gói quý / năm
        </a>
      </p>

      {pendingMine && !order && (
        <div className="mx-auto mt-6 flex max-w-3xl flex-wrap items-center justify-between gap-3 rounded-2xl border border-amber-200 bg-amber-50 px-5 py-4 dark:border-amber-900 dark:bg-amber-950/40" role="alert">
          <p className="text-sm font-semibold text-amber-800 dark:text-amber-200">
            ⏳ Bạn có giao dịch chưa hoàn tất: {pendingMine.kind === "plan" ? `gói ${pendingMine.plan_slug}` : `thêm ${pendingMine.gb} GB`} — {formatMoney(pendingMine.amount)} VNĐ
          </p>
          <button type="button" onClick={() => setOrder(pendingMine)} className="rounded-lg bg-amber-500 px-4 py-2 text-sm font-bold text-white transition hover:bg-amber-600">
            Xem lại để chuyển khoản
          </button>
        </div>
      )}

      {user && subscription?.unlimited && (
        <div className="mx-auto mt-6 max-w-3xl rounded-2xl border border-emerald-200 bg-emerald-50 px-5 py-4 text-center dark:border-emerald-900 dark:bg-emerald-950/40" role="status">
          <p className="font-semibold text-emerald-800 dark:text-emerald-200">
            🔓 Bản local đã mở khóa toàn bộ tính năng — không giới hạn số kênh và dung lượng, không cần nâng cấp để dùng.
          </p>
          <p className="mt-1 text-sm text-emerald-700 dark:text-emerald-300">
            Bảng giá bên dưới vẫn hiển thị để đối chiếu như bản gốc; bạn vẫn tạo được đơn thử nếu muốn trải nghiệm luồng thanh toán.
          </p>
        </div>
      )}

      <div className="mt-8 grid gap-5 md:grid-cols-2 xl:grid-cols-4">
        {freePlan && planCard(freePlan)}
        {paidPlans.map(planCard)}
      </div>

      {/* Mua thêm dung lượng */}
      <section className="mx-auto mt-12 max-w-4xl rounded-3xl bg-white p-6 shadow md:p-8 dark:bg-slate-800">
        <p className="text-center text-xs font-bold tracking-widest text-emerald-600 dark:text-emerald-400">CHỈ CẦN THÊM CHỖ, KHÔNG CẦN THÊM KÊNH?</p>
        <h2 className="mt-2 flex items-center justify-center gap-2 text-center text-xl font-extrabold text-slate-800 dark:text-slate-100">
          <HardDrive className="h-6 w-6 text-emerald-500" /> Mua thêm dung lượng lưu trữ
        </h2>
        <p className="mx-auto mt-2 max-w-2xl text-center text-sm text-slate-600 dark:text-slate-300">
          Cộng thẳng vào hạn mức gói hiện tại của bạn, không phải nâng gói. Phù hợp khi bạn theo dõi ít kênh
          nhưng livestream dài nên nhanh đầy chỗ. Giá mỗi tháng ở mọi kỳ hạn là như nhau (quý = ×3, năm = ×12),
          không giảm giá. Đây là <b>phí hạ tầng lưu trữ</b>, không phải phí nội dung.
        </p>
        <div className="mt-6 flex flex-wrap items-center justify-center gap-2" role="group" aria-label="Chọn dung lượng mua thêm">
          {data.addon_options_gb.map((gb) => (
            <button key={gb} type="button" onClick={() => setAddonGb(gb)} aria-pressed={addonGb === gb}
              className={`rounded-xl px-4 py-2.5 font-semibold transition ${
                addonGb === gb ? "bg-emerald-500 text-white shadow" : "border border-slate-300 text-slate-700 hover:bg-slate-50 dark:border-slate-600 dark:text-slate-200 dark:hover:bg-slate-700"
              }`}>
              {gb} GB
            </button>
          ))}
        </div>
        <p className="mt-3 text-center text-sm text-slate-500 dark:text-slate-400">
          {formatMoney(data.addon_price_per_gb_month)}đ / GB / tháng · Kỳ hạn: {period} tháng · Tổng:{" "}
          <b className="text-slate-800 dark:text-slate-100">{formatMoney(addonPrice)} VNĐ</b>
        </p>
        <div className="mt-5 text-center">
          <button type="button" disabled={creating} onClick={() => void createOrder("addon", "", addonGb)} className={btnPrimary}>
            {creating ? <Loader2 className="h-4 w-4 animate-spin" /> : <CreditCard className="h-4 w-4" />}
            Mua thêm {addonGb} GB
          </button>
        </div>
      </section>

      {/* Lưu ý kỳ hạn + mục đích phí */}
      <section id="luu-y-ky-han" className="mx-auto mt-10 max-w-4xl scroll-mt-24 space-y-5">
        <div className="rounded-2xl border border-amber-200 bg-amber-50 p-6 dark:border-amber-900 dark:bg-amber-950/30">
          <h2 className="font-extrabold text-amber-900 dark:text-amber-100">Lưu ý trước khi chọn gói dài ngày (quý / năm)</h2>
          <p className="mt-2 text-sm leading-relaxed text-amber-900/90 dark:text-amber-100/90">
            Gói quý và gói năm là hình thức <b>trả trước trọn kỳ hạn</b>. Dịch vụ phụ thuộc vào nền tảng nguồn
            (Douyin/TikTok) và hạ tầng lưu trữ của bên thứ ba. Nếu nền tảng nguồn thay đổi chính sách hoặc chặn kỹ
            thuật khiến dịch vụ không thể tiếp tục hỗ trợ tính năng, chúng tôi sẽ thông báo, hỗ trợ lấy lại dữ liệu
            đã lưu và <b>hoàn phí theo tỉ lệ</b> phần kỳ hạn không còn dùng được. Nếu bạn tự ngừng sử dụng giữa chừng
            thì phần thời gian còn lại không được hoàn. Vì vậy hãy cân nhắc kỹ: nếu chưa chắc chắn về nhu cầu dài
            hạn, nên chọn <b>gói theo tháng</b> — giá mỗi tháng là như nhau ở mọi kỳ hạn.
          </p>
          <p className="mt-2 text-sm text-amber-900/80 dark:text-amber-100/80">
            Cần gói cao hơn? Vui lòng <Link to="/support" className="font-semibold underline">liên hệ Admin</Link> để được hỗ trợ.
          </p>
        </div>
        <div className="rounded-2xl bg-white p-6 shadow dark:bg-slate-800">
          <h2 className="font-extrabold text-slate-800 dark:text-slate-100">Mục đích sử dụng &amp; bản chất khoản phí</h2>
          <p className="mt-2 text-sm leading-relaxed text-slate-600 dark:text-slate-300">
            TikDou được tạo ra để người dùng <b>sưu tầm và lưu trữ cá nhân</b> các nội dung mà họ có quyền tải
            xuống. Dịch vụ không được tạo ra để thực hiện bất kỳ hành vi vi phạm pháp luật nào. Khoản phí trong các
            gói là <b>phí hạ tầng kỹ thuật</b> — chi phí vận hành hệ thống, băng thông và dung lượng lưu trữ, tính
            theo dung lượng và số kênh bạn sử dụng; không phải tiền mua, bán hay cấp phép bản quyền nội dung.
            Người dùng tự chịu trách nhiệm về tính hợp pháp của nội dung mình yêu cầu sưu tầm.
          </p>
        </div>
        <p className="text-center text-xs text-slate-400">
          Lưu ý: các gói (subscription) hiện tại của bạn vẫn hoạt động bình thường cho tới khi hết hạn.
        </p>
      </section>

      {/* Đơn của tôi */}
      {user && myOrders.length > 0 && (
        <section className="mx-auto mt-10 max-w-4xl">
          <h2 className="text-lg font-extrabold text-slate-800 dark:text-slate-100">Đơn hàng của tôi</h2>
          <div className="mt-3 overflow-x-auto rounded-2xl bg-white shadow dark:bg-slate-800">
            <table className="w-full min-w-[640px] text-left text-sm">
              <thead className="border-b border-slate-100 text-slate-500 dark:border-slate-700 dark:text-slate-400">
                <tr>
                  <th className="px-4 py-3 font-semibold">Nội dung</th>
                  <th className="px-4 py-3 font-semibold">Số tiền</th>
                  <th className="px-4 py-3 font-semibold">Mã CK</th>
                  <th className="px-4 py-3 font-semibold">Tạo lúc</th>
                  <th className="px-4 py-3 font-semibold">Trạng thái</th>
                  <th className="px-4 py-3" />
                </tr>
              </thead>
              <tbody>
                {myOrders.map((o) => (
                  <tr key={o.id} className="border-b border-slate-50 last:border-0 dark:border-slate-700/60">
                    <td className="px-4 py-3 text-slate-700 dark:text-slate-200">
                      {o.kind === "plan" ? `Gói ${o.plan_slug} · ${o.months} tháng` : `Thêm ${o.gb} GB · ${o.months} tháng`}
                    </td>
                    <td className="px-4 py-3 font-semibold text-slate-800 dark:text-slate-100">{formatMoney(o.amount)} VNĐ</td>
                    <td className="px-4 py-3 font-mono text-xs">{o.transfer_content}</td>
                    <td className="px-4 py-3 text-slate-500 dark:text-slate-400">{formatDate(o.created_at)}</td>
                    <td className="px-4 py-3"><StatusBadge status={o.status} /></td>
                    <td className="px-4 py-3 text-right">
                      {o.status === "pending" && (
                        <button type="button" onClick={() => setOrder(o)} className="rounded-lg bg-amber-500 px-3 py-1.5 text-xs font-bold text-white hover:bg-amber-600">
                          Thanh toán
                        </button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {/* FAQ */}
      <section className="mx-auto mt-12 max-w-3xl">
        <h2 className="text-center text-xl font-extrabold text-slate-800 dark:text-slate-100">Câu hỏi thường gặp</h2>
        <div className="mt-5 space-y-3">
          {faqs.map((f, i) => (
            <div key={f.q} className="overflow-hidden rounded-xl bg-white shadow dark:bg-slate-800">
              <button type="button" onClick={() => setOpenFaq(openFaq === i ? null : i)} aria-expanded={openFaq === i}
                className="flex w-full items-center justify-between gap-3 px-5 py-4 text-left font-semibold text-slate-800 dark:text-slate-100">
                <span>{f.q}</span>
                <ChevronDown className={`h-5 w-5 shrink-0 transition ${openFaq === i ? "rotate-180" : ""}`} />
              </button>
              {openFaq === i && <p className="animate-fadeIn px-5 pb-4 text-sm leading-relaxed text-slate-600 dark:text-slate-300">{f.a}</p>}
            </div>
          ))}
        </div>
      </section>

      {/* Modal thanh toán */}
      {order && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center bg-black/60 p-4" role="dialog" aria-modal="true" aria-label="Thanh toán chuyển khoản">
          <div className="animate-popIn max-h-[92vh] w-full max-w-lg overflow-y-auto rounded-2xl bg-white p-6 shadow-2xl dark:bg-slate-800">
            <div className="flex items-start justify-between gap-3">
              <h2 className="flex items-center gap-2 text-lg font-extrabold text-slate-800 dark:text-slate-100">
                <CreditCard className="h-6 w-6 text-emerald-500" />
                Thanh toán bằng chuyển khoản
              </h2>
              <button type="button" onClick={() => setOrder(null)} aria-label="Đóng" className="text-slate-400 hover:text-slate-600 dark:hover:text-slate-200">
                <X className="h-6 w-6" />
              </button>
            </div>

            <p className="mt-2 text-sm text-slate-600 dark:text-slate-300">
              {order.kind === "plan" ? `Gói ${order.plan_slug}` : `Mua thêm ${order.gb} GB`} · {order.months} tháng ·{" "}
              <b>{formatMoney(order.amount)} VNĐ</b>
            </p>

            {order.bank.account_no ? (
              <>
                {order.qr_url && (
                  <img src={order.qr_url} alt="Mã QR chuyển khoản" className="mx-auto mt-4 h-52 w-52 rounded-xl border border-slate-200 object-contain dark:border-slate-700" />
                )}
                <p className="mt-2 text-center text-xs text-slate-400">Quét mã bằng app ngân hàng để chuyển khoản nhanh</p>
                <dl className="mt-4 space-y-2 rounded-xl bg-slate-50 p-4 text-sm dark:bg-slate-900">
                  <div className="flex justify-between gap-3"><dt className="text-slate-500 dark:text-slate-400">Ngân hàng</dt><dd className="font-semibold">{order.bank.bank_name || order.bank.bank_code}</dd></div>
                  <div className="flex items-center justify-between gap-3">
                    <dt className="text-slate-500 dark:text-slate-400">Số tài khoản</dt>
                    <dd className="flex items-center gap-2 font-semibold">
                      {order.bank.account_no}
                      <button type="button" onClick={() => void copyText(order.bank.account_no, "số tài khoản")} aria-label="Sao chép số tài khoản" className="text-emerald-600 hover:text-emerald-700"><Copy className="h-4 w-4" /></button>
                    </dd>
                  </div>
                  <div className="flex justify-between gap-3"><dt className="text-slate-500 dark:text-slate-400">Chủ tài khoản</dt><dd className="font-semibold">{order.bank.account_name}</dd></div>
                  <div className="flex justify-between gap-3"><dt className="text-slate-500 dark:text-slate-400">Số tiền</dt><dd className="font-semibold text-red-600 dark:text-red-400">{formatMoney(order.amount)} VNĐ</dd></div>
                  <div className="flex items-center justify-between gap-3">
                    <dt className="text-slate-500 dark:text-slate-400">Nội dung CK</dt>
                    <dd className="flex items-center gap-2 font-mono font-bold text-emerald-700 dark:text-emerald-300">
                      {order.transfer_content}
                      <button type="button" onClick={() => void copyText(order.transfer_content, "nội dung chuyển khoản")} aria-label="Sao chép nội dung chuyển khoản" className="text-emerald-600 hover:text-emerald-700"><Copy className="h-4 w-4" /></button>
                    </dd>
                  </div>
                </dl>
              </>
            ) : (
              <div className="mt-4 rounded-xl bg-amber-50 p-4 text-sm text-amber-900 dark:bg-amber-950/40 dark:text-amber-200">
                <p className="font-semibold">Chưa cấu hình tài khoản nhận tiền.</p>
                <p className="mt-1">Bản local này chưa đặt <code className="font-mono">BANK_CODE / BANK_ACCOUNT_NO</code> trong file <code className="font-mono">backend/.env</code> nên không hiện QR. Bạn vẫn có thể bấm “Tôi đã chuyển khoản” để kích hoạt gói ngay khi chạy demo (hoặc tắt bằng <code className="font-mono">AUTO_APPROVE_PAYMENTS=false</code> để admin duyệt thủ công).</p>
              </div>
            )}

            <p className="mt-4 text-sm text-slate-600 dark:text-slate-300">
              Chuyển đúng <b>số tiền</b> và <b>nội dung CK</b> ở trên (nội dung để mặc định của app ngân hàng nếu hệ thống tự điền đúng mã), sau đó bấm nút bên dưới.
            </p>
            <ul className="mt-3 space-y-1 text-xs text-slate-500 dark:text-slate-400">
              <li>• Trả trước trọn kỳ hạn. Tự ngừng giữa chừng không được hoàn phần còn lại; dịch vụ ngừng thì hoàn theo tỉ lệ.</li>
              <li>• Tạo yêu cầu mà không thanh toán đúng hạn có thể khiến tài khoản bị khóa tính năng nâng cấp.</li>
              <li>• Đây là phí hạ tầng lưu trữ &amp; vận hành, không phải phí bản quyền nội dung.</li>
            </ul>

            <div className="mt-6 flex flex-wrap gap-3">
              <button type="button" disabled={confirming} onClick={() => void confirmOrder()} className={`${btnPrimary} flex-1`}>
                {confirming ? <Loader2 className="h-4 w-4 animate-spin" /> : <BadgeCheck className="h-4 w-4" />}
                Tôi đã chuyển khoản
              </button>
              <button type="button" onClick={() => setOrder(null)} className={btnGhost}>Để sau (xác nhận sau)</button>
            </div>
            <p className="mt-3 text-center text-xs text-slate-400">
              Tạo lúc {formatDate(order.created_at)} · Trạng thái: <StatusBadge status={order.status} />
            </p>
          </div>
        </div>
      )}
    </div>
  );
}
