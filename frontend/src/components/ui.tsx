import { createContext, useCallback, useContext, useState } from "react";
import type { ReactNode } from "react";
import { AlertTriangle, CheckCircle2, Info, X } from "lucide-react";

type ToastKind = "success" | "error" | "info";
interface Toast {
  id: number;
  kind: ToastKind;
  message: string;
}

const ToastContext = createContext<(message: string, kind?: ToastKind) => void>(() => {});

export function useToast() {
  return useContext(ToastContext);
}

export function ToastProvider({ children }: { children: ReactNode }) {
  const [toasts, setToasts] = useState<Toast[]>([]);

  const push = useCallback((message: string, kind: ToastKind = "info") => {
    const id = Date.now() + Math.random();
    setToasts((t) => [...t, { id, kind, message }]);
    window.setTimeout(() => setToasts((t) => t.filter((x) => x.id !== id)), 4500);
  }, []);

  const dismiss = (id: number) => setToasts((t) => t.filter((x) => x.id !== id));

  return (
    <ToastContext.Provider value={push}>
      {children}
      <div className="fixed top-4 right-4 z-[9999] flex w-[min(92vw,360px)] flex-col gap-2" role="status" aria-live="polite">
        {toasts.map((t) => (
          <div
            key={t.id}
            className={`animate-popIn flex items-start gap-2 rounded-xl border bg-white px-4 py-3 shadow-xl dark:bg-slate-800 ${
              t.kind === "error"
                ? "border-red-200 text-red-800 dark:border-red-900 dark:text-red-200"
                : t.kind === "success"
                  ? "border-emerald-200 text-emerald-800 dark:border-emerald-900 dark:text-emerald-200"
                  : "border-slate-200 text-slate-800 dark:border-slate-700 dark:text-slate-100"
            }`}
          >
            {t.kind === "error" ? (
              <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-red-500" />
            ) : t.kind === "success" ? (
              <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-emerald-500" />
            ) : (
              <Info className="mt-0.5 h-5 w-5 shrink-0 text-sky-500" />
            )}
            <p className="flex-1 text-sm leading-snug">{t.message}</p>
            <button type="button" onClick={() => dismiss(t.id)} aria-label="Đóng thông báo"
              className="text-slate-400 hover:text-slate-600 dark:hover:text-slate-200">
              <X className="h-4 w-4" />
            </button>
          </div>
        ))}
      </div>
    </ToastContext.Provider>
  );
}

export function Spinner({ label = "Đang xử lý..." }: { label?: string }) {
  return (
    <div className="py-10 text-center" role="status">
      <div className="gradient-spinner" />
      <p className="mt-4 animate-pulse font-medium text-slate-600 dark:text-slate-300">{label}</p>
    </div>
  );
}

export function EmptyState({ title, children }: { title: string; children?: ReactNode }) {
  return (
    <div className="rounded-2xl border border-dashed border-slate-300 bg-white/70 px-6 py-10 text-center dark:border-slate-600 dark:bg-slate-800/60">
      <p className="font-semibold text-slate-700 dark:text-slate-200">{title}</p>
      {children ? <div className="mt-2 text-sm text-slate-500 dark:text-slate-400">{children}</div> : null}
    </div>
  );
}

export const inputCls =
  "w-full rounded-xl border-2 border-slate-200 bg-white px-4 py-2.5 text-slate-900 outline-none transition focus:border-emerald-500 focus:ring-2 focus:ring-emerald-100 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100 dark:focus:ring-emerald-900/40";

export const btnPrimary =
  "inline-flex items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-emerald-500 to-emerald-600 px-5 py-2.5 font-semibold text-white shadow transition hover:from-emerald-600 hover:to-emerald-700 disabled:cursor-not-allowed disabled:opacity-60";

export const btnGhost =
  "inline-flex items-center justify-center gap-2 rounded-xl border border-slate-300 bg-white px-4 py-2.5 font-medium text-slate-700 transition hover:bg-slate-50 dark:border-slate-600 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700 disabled:cursor-not-allowed disabled:opacity-60";

export function StatusBadge({ status }: { status: string }) {
  const map: Record<string, string> = {
    live: "bg-red-100 text-red-700 dark:bg-red-950 dark:text-red-300",
    ended: "bg-slate-200 text-slate-700 dark:bg-slate-700 dark:text-slate-200",
    recording: "bg-red-100 text-red-700 dark:bg-red-950 dark:text-red-300",
    scheduled: "bg-sky-100 text-sky-700 dark:bg-sky-950 dark:text-sky-300",
    failed: "bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-300",
    pending: "bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-300",
    awaiting_confirm: "bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-300",
    confirmed: "bg-emerald-100 text-emerald-700 dark:bg-emerald-950 dark:text-emerald-300",
    rejected: "bg-red-100 text-red-700 dark:bg-red-950 dark:text-red-300",
    cancelled: "bg-slate-200 text-slate-600 dark:bg-slate-700 dark:text-slate-300",
    synced: "bg-emerald-100 text-emerald-700 dark:bg-emerald-950 dark:text-emerald-300",
  };
  const label: Record<string, string> = {
    live: "Đang live", ended: "Đã kết thúc", recording: "Đang ghi", scheduled: "Sắp live",
    failed: "Lỗi", pending: "Chờ thanh toán", awaiting_confirm: "Chờ admin duyệt",
    confirmed: "Đã kích hoạt", rejected: "Bị từ chối", cancelled: "Đã hủy", synced: "Đã sao lưu",
  };
  return (
    <span className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-semibold ${map[status] ?? "bg-slate-200 text-slate-700 dark:bg-slate-700 dark:text-slate-200"}`}>
      {label[status] ?? status}
    </span>
  );
}
