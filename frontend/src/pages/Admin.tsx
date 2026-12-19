import { useCallback, useEffect, useState } from "react";
import {
  CreditCard, Inbox, LayoutDashboard, Loader2, MessagesSquare, ShieldCheck,
  Users, MonitorPlay, Clapperboard,
} from "lucide-react";
import { api } from "../lib/api";
import type { Order, SupportMessage, User } from "../lib/api";
import { btnGhost, btnPrimary, EmptyState, Spinner, StatusBadge, useToast } from "../components/ui";
import { SendForm, Thread } from "./Support";
import { formatDate, formatMoney } from "../lib/format";

interface Stats {
  users: number; channels: number; videos: number; lives: number;
  orders_pending: number; revenue: number; support_unread: number;
}

interface AdminUser extends User {
  plan_slug: string;
  plan_name: string;
  channels_count: number;
}

interface InboxItem {
  user_id: number;
  username: string;
  last_message: string;
  last_at: string | null;
  unread: number;
}

type Tab = "overview" | "users" | "orders" | "support";

export default function AdminPage() {
  const toast = useToast();
  const [tab, setTab] = useState<Tab>("overview");
  const [loading, setLoading] = useState(true);
  const [stats, setStats] = useState<Stats | null>(null);
  const [users, setUsers] = useState<AdminUser[]>([]);
  const [orders, setOrders] = useState<Order[]>([]);
  const [inbox, setInbox] = useState<InboxItem[]>([]);
  const [selectedUser, setSelectedUser] = useState<number | null>(null);
  const [thread, setThread] = useState<SupportMessage[]>([]);
  const [threadLoading, setThreadLoading] = useState(false);
  const [busyOrder, setBusyOrder] = useState<number | null>(null);

  const loadAll = useCallback(async () => {
    try {
      const [s, u, o, ib] = await Promise.all([
        api.get<Stats>("/api/admin/stats"),
        api.get<AdminUser[]>("/api/admin/users"),
        api.get<Order[]>("/api/admin/orders"),
        api.get<InboxItem[]>("/api/admin/support/inbox"),
      ]);
      setStats(s);
      setUsers(u);
      setOrders(o);
      setInbox(ib);
    } catch (err) {
      toast(err instanceof Error ? err.message : "Không tải được dữ liệu quản trị.", "error");
    } finally {
      setLoading(false);
    }
  }, [toast]);

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  const loadThread = useCallback(async (userId: number) => {
    setThreadLoading(true);
    try {
      setThread(await api.get<SupportMessage[]>(`/api/support/messages?user_id=${userId}`));
    } catch (err) {
      toast(err instanceof Error ? err.message : "Không tải được cuộc trò chuyện.", "error");
    } finally {
      setThreadLoading(false);
    }
  }, [toast]);

  const selectUser = (userId: number) => {
    setSelectedUser(userId);
    void loadThread(userId).then(() => void loadAll());
  };

  const patchUser = async (u: AdminUser, body: { is_active?: boolean; role?: string }) => {
    try {
      await api.patch(`/api/admin/users/${u.id}`, body);
      toast("Đã cập nhật người dùng.", "success");
      await loadAll();
    } catch (err) {
      toast(err instanceof Error ? err.message : "Cập nhật thất bại.", "error");
    }
  };

  const decideOrder = async (order: Order, approve: boolean) => {
    setBusyOrder(order.id);
    try {
      await api.post(`/api/admin/orders/${order.id}/${approve ? "approve" : "reject"}`, {});
      toast(approve ? "Đã duyệt đơn — gói đã kích hoạt cho người dùng." : "Đã từ chối đơn hàng.", "success");
      await loadAll();
    } catch (err) {
      toast(err instanceof Error ? err.message : "Thao tác thất bại.", "error");
    } finally {
      setBusyOrder(null);
    }
  };

  const sendReply = async (body: string) => {
    if (!selectedUser) return;
    const msg = await api.post<SupportMessage>("/api/support/messages", {
      body, user_id: selectedUser,
    });
    setThread((xs) => [...xs, msg]);
    void loadAll();
  };

  const tabs: { id: Tab; label: string; icon: React.ReactNode; badge?: number }[] = [
    { id: "overview", label: "Tổng quan", icon: <LayoutDashboard className="h-4 w-4" /> },
    { id: "users", label: "Người dùng", icon: <Users className="h-4 w-4" /> },
    { id: "orders", label: "Đơn hàng", icon: <CreditCard className="h-4 w-4" />, badge: stats?.orders_pending },
    { id: "support", label: "Hỗ trợ", icon: <MessagesSquare className="h-4 w-4" />, badge: stats?.support_unread },
  ];

  if (loading) return <Spinner label="Đang tải trang quản trị..." />;

  return (
    <div className="animate-fadeIn py-8">
      <h1 className="flex items-center gap-2 text-2xl font-extrabold text-slate-800 dark:text-slate-100">
        <ShieldCheck className="h-7 w-7 text-emerald-500" /> Trang quản trị
      </h1>
      <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
        Quản lý người dùng, duyệt đơn hàng chuyển khoản và trả lời hỗ trợ.
      </p>

      <div className="mt-6 flex flex-wrap gap-2" role="tablist" aria-label="Mục quản trị">
        {tabs.map((t) => (
          <button
            key={t.id} type="button" role="tab" aria-selected={tab === t.id}
            onClick={() => setTab(t.id)}
            className={`inline-flex items-center gap-2 rounded-xl px-4 py-2.5 font-semibold transition ${
              tab === t.id ? "bg-emerald-500 text-white shadow" : "bg-white text-slate-700 hover:bg-slate-50 dark:bg-slate-800 dark:text-slate-200"
            }`}
          >
            {t.icon} {t.label}
            {!!t.badge && (
              <span className="rounded-full bg-red-500 px-1.5 py-0.5 text-[11px] font-bold text-white">{t.badge}</span>
            )}
          </button>
        ))}
      </div>

      {tab === "overview" && stats && (
        <div className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {[
            { icon: <Users className="h-6 w-6" />, label: "Người dùng", value: stats.users },
            { icon: <MonitorPlay className="h-6 w-6" />, label: "Kênh sao lưu", value: stats.channels },
            { icon: <Clapperboard className="h-6 w-6" />, label: "Video đã lưu", value: stats.videos },
            { icon: <CreditCard className="h-6 w-6" />, label: "Doanh thu đã xác nhận", value: `${formatMoney(stats.revenue)} VNĐ` },
            { icon: <Inbox className="h-6 w-6" />, label: "Đơn chờ xử lý", value: stats.orders_pending },
            { icon: <MessagesSquare className="h-6 w-6" />, label: "Tin hỗ trợ chưa đọc", value: stats.support_unread },
          ].map((c) => (
            <div key={c.label} className="rounded-2xl bg-white p-5 shadow dark:bg-slate-800">
              <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-emerald-100 text-emerald-600 dark:bg-emerald-950 dark:text-emerald-300">{c.icon}</div>
              <p className="mt-3 text-2xl font-extrabold text-slate-800 dark:text-slate-100">{c.value}</p>
              <p className="text-sm text-slate-500 dark:text-slate-400">{c.label}</p>
            </div>
          ))}
        </div>
      )}

      {tab === "users" && (
        <div className="mt-6 overflow-x-auto rounded-2xl bg-white shadow dark:bg-slate-800">
          <table className="w-full min-w-[760px] text-left text-sm">
            <thead className="border-b border-slate-100 text-slate-500 dark:border-slate-700 dark:text-slate-400">
              <tr>
                <th className="px-4 py-3 font-semibold">Người dùng</th>
                <th className="px-4 py-3 font-semibold">Gói</th>
                <th className="px-4 py-3 font-semibold">Kênh</th>
                <th className="px-4 py-3 font-semibold">Vai trò</th>
                <th className="px-4 py-3 font-semibold">Trạng thái</th>
                <th className="px-4 py-3 font-semibold">Ngày tạo</th>
                <th className="px-4 py-3" />
              </tr>
            </thead>
            <tbody>
              {users.map((u) => (
                <tr key={u.id} className="border-b border-slate-50 last:border-0 dark:border-slate-700/60">
                  <td className="px-4 py-3">
                    <p className="font-semibold text-slate-800 dark:text-slate-100">{u.fullname || u.username}</p>
                    <p className="text-xs text-slate-400">@{u.username}{u.email ? ` · ${u.email}` : ""}</p>
                  </td>
                  <td className="px-4 py-3">{u.plan_name}</td>
                  <td className="px-4 py-3">{u.channels_count}</td>
                  <td className="px-4 py-3">{u.role === "admin" ? "Admin" : "Người dùng"}</td>
                  <td className="px-4 py-3">
                    <span className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${u.is_active ? "bg-emerald-100 text-emerald-700 dark:bg-emerald-950 dark:text-emerald-300" : "bg-red-100 text-red-700 dark:bg-red-950 dark:text-red-300"}`}>
                      {u.is_active ? "Hoạt động" : "Đã khóa"}
                    </span>
                  </td>
                  <td className="px-4 py-3 text-slate-500 dark:text-slate-400">{formatDate(u.created_at)}</td>
                  <td className="px-4 py-3">
                    <div className="flex flex-wrap justify-end gap-1.5">
                      <button type="button" onClick={() => void patchUser(u, { is_active: !u.is_active })} className={btnGhost}>
                        {u.is_active ? "Khóa" : "Mở khóa"}
                      </button>
                      <button type="button" disabled={u.role === "admin"}
                        onClick={() => void patchUser(u, { role: u.role === "admin" ? "user" : "admin" })} className={btnGhost}>
                        {u.role === "admin" ? "Giáng quyền" : "Thăng admin"}
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          {users.length === 0 && <p className="p-6 text-center text-sm text-slate-400">Chưa có người dùng nào.</p>}
        </div>
      )}

      {tab === "orders" && (
        <div className="mt-6 overflow-x-auto rounded-2xl bg-white shadow dark:bg-slate-800">
          <table className="w-full min-w-[820px] text-left text-sm">
            <thead className="border-b border-slate-100 text-slate-500 dark:border-slate-700 dark:text-slate-400">
              <tr>
                <th className="px-4 py-3 font-semibold">Người dùng</th>
                <th className="px-4 py-3 font-semibold">Đơn hàng</th>
                <th className="px-4 py-3 font-semibold">Số tiền</th>
                <th className="px-4 py-3 font-semibold">Mã CK</th>
                <th className="px-4 py-3 font-semibold">Trạng thái</th>
                <th className="px-4 py-3 font-semibold">Tạo lúc</th>
                <th className="px-4 py-3" />
              </tr>
            </thead>
            <tbody>
              {orders.map((o) => (
                <tr key={o.id} className="border-b border-slate-50 last:border-0 dark:border-slate-700/60">
                  <td className="px-4 py-3 font-medium">{o.username ?? `#${o.user_id}`}</td>
                  <td className="px-4 py-3">
                    {o.kind === "plan" ? `Gói ${o.plan_slug} · ${o.months} tháng` : `Thêm ${o.gb} GB · ${o.months} tháng`}
                  </td>
                  <td className="px-4 py-3 font-semibold">{formatMoney(o.amount)} VNĐ</td>
                  <td className="px-4 py-3 font-mono text-xs">{o.transfer_content}</td>
                  <td className="px-4 py-3"><StatusBadge status={o.status} /></td>
                  <td className="px-4 py-3 text-slate-500 dark:text-slate-400">{formatDate(o.created_at)}</td>
                  <td className="px-4 py-3">
                    {(o.status === "pending" || o.status === "awaiting_confirm") && (
                      <div className="flex justify-end gap-1.5">
                        <button type="button" disabled={busyOrder === o.id} onClick={() => void decideOrder(o, true)} className={`${btnPrimary} px-3 py-1.5 text-xs`}>
                          {busyOrder === o.id ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : null} Duyệt
                        </button>
                        <button type="button" disabled={busyOrder === o.id} onClick={() => void decideOrder(o, false)} className={`${btnGhost} px-3 py-1.5 text-xs text-red-600`}>
                          Từ chối
                        </button>
                      </div>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          {orders.length === 0 && <p className="p-6 text-center text-sm text-slate-400">Chưa có đơn hàng nào.</p>}
        </div>
      )}

      {tab === "support" && (
        <div className="mt-6 grid gap-5 lg:grid-cols-[320px_1fr]">
          <div className="space-y-2">
            {inbox.length === 0 ? (
              <EmptyState title="Chưa có cuộc trò chuyện nào">Khi người dùng gửi tin hỗ trợ, cuộc trò chuyện sẽ xuất hiện tại đây.</EmptyState>
            ) : (
              inbox.map((item) => (
                <button
                  key={item.user_id} type="button" onClick={() => selectUser(item.user_id)}
                  aria-pressed={selectedUser === item.user_id}
                  className={`w-full rounded-2xl p-4 text-left shadow transition ${
                    selectedUser === item.user_id
                      ? "bg-emerald-50 ring-2 ring-emerald-400 dark:bg-emerald-950/50"
                      : "bg-white hover:bg-slate-50 dark:bg-slate-800 dark:hover:bg-slate-700/60"
                  }`}
                >
                  <span className="flex items-center justify-between gap-2">
                    <span className="truncate font-bold text-slate-800 dark:text-slate-100">@{item.username}</span>
                    {item.unread > 0 && (
                      <span className="rounded-full bg-red-500 px-2 py-0.5 text-xs font-bold text-white">{item.unread}</span>
                    )}
                  </span>
                  <span className="mt-1 line-clamp-2 block text-sm text-slate-500 dark:text-slate-400">{item.last_message}</span>
                  <span className="mt-1 block text-xs text-slate-400">{formatDate(item.last_at)}</span>
                </button>
              ))
            )}
          </div>
          <div className="overflow-hidden rounded-2xl bg-white shadow dark:bg-slate-800">
            {!selectedUser ? (
              <div className="p-6">
                <EmptyState title="Chọn một cuộc trò chuyện">Bấm vào một người dùng bên trái để xem và trả lời.</EmptyState>
              </div>
            ) : threadLoading ? (
              <Spinner label="Đang tải cuộc trò chuyện..." />
            ) : (
              <>
                <Thread messages={thread} meRole="admin" />
                <SendForm key={selectedUser} onSend={sendReply} placeholder="Trả lời người dùng..." />
              </>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
