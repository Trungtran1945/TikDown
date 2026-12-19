import { createContext, useCallback, useContext, useEffect, useState } from "react";
import type { ReactNode } from "react";
import { api, getStoredToken, setStoredToken } from "./api";
import type { Me, SubscriptionInfo } from "./api";

interface AuthState {
  user: Me | null;
  subscription: SubscriptionInfo | null;
  loading: boolean;
  login: (username: string, password: string, remember: boolean) => Promise<Me>;
  register: (payload: {
    username: string; password: string; fullname?: string;
    email?: string; phone?: string; address?: string;
  }) => Promise<Me>;
  logout: () => Promise<void>;
  refresh: () => Promise<Me | null>;
  setSubscription: (s: SubscriptionInfo | null) => void;
}

const AuthContext = createContext<AuthState | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<Me | null>(null);
  const [subscription, setSubscriptionState] = useState<SubscriptionInfo | null>(null);
  const [loading, setLoading] = useState(true);

  const applyMe = useCallback((me: Me | null) => {
    setUser(me);
    setSubscriptionState(me?.subscription ?? null);
  }, []);

  const refresh = useCallback(async (): Promise<Me | null> => {
    try {
      const me = await api.get<Me>("/api/auth/me");
      applyMe(me);
      return me;
    } catch {
      applyMe(null);
      return null;
    }
  }, [applyMe]);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      // Cookie HttpOnly hoặc token đã lưu đều được backend chấp nhận.
      void getStoredToken();
      const me = await refresh();
      if (!cancelled) void me;
      setLoading(false);
    })();
    return () => {
      cancelled = true;
    };
  }, [refresh]);

  const login = useCallback(async (username: string, password: string, remember: boolean) => {
    const res = await api.post<{ user: Me; token: string }>("/api/auth/login", {
      username, password, remember,
    });
    setStoredToken(res.token);
    const me = await refresh();
    return me ?? res.user;
  }, [refresh]);

  const register = useCallback(async (payload: {
    username: string; password: string; fullname?: string;
    email?: string; phone?: string; address?: string;
  }) => {
    const res = await api.post<{ user: Me; token: string }>("/api/auth/register", payload);
    setStoredToken(res.token);
    const me = await refresh();
    return me ?? res.user;
  }, [refresh]);

  const logout = useCallback(async () => {
    try {
      await api.post("/api/auth/logout");
    } catch {
      /* vẫn đăng xuất phía client */
    }
    setStoredToken(null);
    applyMe(null);
  }, [applyMe]);

  const setSubscription = useCallback((s: SubscriptionInfo | null) => {
    setSubscriptionState(s);
  }, []);

  return (
    <AuthContext.Provider
      value={{ user, subscription, loading, login, register, logout, refresh, setSubscription }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth(): AuthState {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error("useAuth phải nằm trong AuthProvider");
  return ctx;
}
