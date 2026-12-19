import { useCallback, useEffect, useRef, useState } from "react";
import type { FormEvent } from "react";
import { MessageCircle, Send } from "lucide-react";
import { api } from "../lib/api";
import type { SupportMessage } from "../lib/api";
import { useAuth } from "../lib/auth";
import { btnPrimary, EmptyState, Spinner, useToast } from "../components/ui";
import { formatDate } from "../lib/format";

export function Thread({ messages, meRole }: { messages: SupportMessage[]; meRole: "user" | "admin" }) {
  const bottomRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages.length]);

  if (messages.length === 0) {
    return (
      <EmptyState title="Chưa có tin nhắn nào">
        Hãy viết tin nhắn đầu tiên bên dưới — quản trị viên sẽ trả lời trong trang quản trị.
      </EmptyState>
    );
  }
  return (
    <div className="space-y-3 px-4 py-4" role="log" aria-label="Nội dung hỗ trợ">
      {messages.map((m) => {
        const mine = m.sender_role === meRole;
        return (
          <div key={m.id} className={`flex ${mine ? "justify-end" : "justify-start"}`}>
            <div
              className={`max-w-[80%] rounded-2xl px-4 py-2.5 text-sm shadow-sm ${
                mine
                  ? "rounded-br-md bg-emerald-500 text-white"
                  : "rounded-bl-md bg-slate-100 text-slate-800 dark:bg-slate-700 dark:text-slate-100"
              }`}
            >
              <p className="whitespace-pre-wrap break-words">{m.body}</p>
              <p className={`mt-1 text-right text-[11px] ${mine ? "text-emerald-100" : "text-slate-400"}`}>
                {m.sender_role === "admin" ? "Admin" : "Bạn"} · {formatDate(m.created_at)}
              </p>
            </div>
          </div>
        );
      })}
      <div ref={bottomRef} />
    </div>
  );
}

export function SendForm({ onSend, placeholder }: {
  onSend: (body: string) => Promise<void>; placeholder?: string;
}) {
  const [body, setBody] = useState("");
  const [busy, setBusy] = useState(false);
  const toast = useToast();

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (!body.trim()) return;
    setBusy(true);
    try {
      await onSend(body.trim());
      setBody("");
    } catch (err) {
      toast(err instanceof Error ? err.message : "Gửi tin nhắn thất bại.", "error");
    } finally {
      setBusy(false);
    }
  };

  return (
    <form onSubmit={submit} className="flex items-end gap-2 border-t border-slate-200 p-3 dark:border-slate-700">
      <label htmlFor="support-input" className="sr-only">Nội dung tin nhắn</label>
      <textarea
        id="support-input" value={body} required rows={2}
        onChange={(e) => setBody(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === "Enter" && !e.shiftKey) {
            e.preventDefault();
            e.currentTarget.form?.requestSubmit();
          }
        }}
        placeholder={placeholder ?? "Nhập tin nhắn... (Enter để gửi, Shift+Enter để xuống dòng)"}
        className="min-h-11 flex-1 resize-none rounded-xl border-2 border-slate-200 bg-white px-3 py-2.5 outline-none focus:border-emerald-500 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
      />
      <button type="submit" disabled={busy || !body.trim()} className={btnPrimary} aria-label="Gửi tin nhắn">
        <Send className="h-4 w-4" /> {busy ? "Đang gửi..." : "Gửi"}
      </button>
    </form>
  );
}

export default function SupportPage() {
  const { user } = useAuth();
  const toast = useToast();
  const [messages, setMessages] = useState<SupportMessage[]>([]);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    try {
      setMessages(await api.get<SupportMessage[]>("/api/support/messages"));
    } catch (err) {
      toast(err instanceof Error ? err.message : "Không tải được cuộc trò chuyện.", "error");
    } finally {
      setLoading(false);
    }
  }, [toast]);

  useEffect(() => {
    void load();
    const t = window.setInterval(() => void load(), 12000);
    return () => window.clearInterval(t);
  }, [load]);

  if (!user) return null;

  const send = async (body: string) => {
    const msg = await api.post<SupportMessage>("/api/support/messages", { body });
    setMessages((xs) => [...xs, msg]);
  };

  return (
    <div className="animate-fadeIn mx-auto max-w-3xl py-8">
      <h1 className="flex items-center gap-2 text-2xl font-extrabold text-slate-800 dark:text-slate-100">
        <MessageCircle className="h-7 w-7 text-emerald-500" /> Hỗ trợ khách hàng
      </h1>
      <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
        Cần giúp đỡ về kênh, gói dịch vụ hay thanh toán? Hãy gửi tin nhắn — quản trị viên sẽ trả lời tại đây.
      </p>
      <div className="mt-6 overflow-hidden rounded-2xl bg-white shadow dark:bg-slate-800">
        {loading ? (
          <Spinner label="Đang tải cuộc trò chuyện..." />
        ) : (
          <>
            <Thread messages={messages} meRole={user.role} />
            <SendForm key={messages.length} onSend={send} />
          </>
        )}
      </div>
    </div>
  );
}
