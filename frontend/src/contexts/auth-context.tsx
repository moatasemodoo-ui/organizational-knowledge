import { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import type { ReactNode } from "react";
import { getStoredToken, storeToken } from "@/services/api";
import { apiErrorMessage, fetchMe, login as apiLogin, logout as apiLogout } from "@/services/auth";
import type { ApiError, User } from "@/services/auth";

export interface LoginResult {
  ok: boolean;
  error?: ApiError;
}

interface AuthContextValue {
  user: User | null;
  loading: boolean;
  login: (username: string, password: string) => Promise<LoginResult>;
  logout: () => Promise<void>;
  refreshUser: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

/**
 * Who is logged in. The token lives in localStorage; on load, focus, and
 * periodic sync we ask GET /auth/me. A 401 immediately clears local state
 * and sends the user back to /login (UA-03.9), while role/capability
 * edits update sidebar and permissions without re-login (UA-04).
 */
export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);

  const refreshUser = useCallback(async () => {
    if (!getStoredToken()) {
      setUser(null);
      setLoading(false);
      return;
    }
    try {
      setUser(await fetchMe());
    } catch {
      storeToken(null);
      setUser(null);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void refreshUser();
  }, [refreshUser]);

  useEffect(() => {
    const onUnauthorized = () => {
      storeToken(null);
      setUser(null);
      setLoading(false);
    };
    const onFocusOrVisible = () => {
      if (document.visibilityState === "visible" && getStoredToken()) {
        void refreshUser();
      }
    };
    window.addEventListener("okp:unauthorized", onUnauthorized);
    window.addEventListener("focus", onFocusOrVisible);
    document.addEventListener("visibilitychange", onFocusOrVisible);
    const interval = window.setInterval(() => {
      if (getStoredToken()) {
        void refreshUser();
      }
    }, 10_000);
    return () => {
      window.removeEventListener("okp:unauthorized", onUnauthorized);
      window.removeEventListener("focus", onFocusOrVisible);
      document.removeEventListener("visibilitychange", onFocusOrVisible);
      window.clearInterval(interval);
    };
  }, [refreshUser]);

  const login = useCallback(async (username: string, password: string): Promise<LoginResult> => {
    try {
      const { token, user: me } = await apiLogin(username, password);
      storeToken(token);
      setUser(me);
      return { ok: true };
    } catch (error) {
      return { ok: false, error: apiErrorMessage(error) };
    }
  }, []);

  const logout = useCallback(async () => {
    try {
      await apiLogout();
    } catch {
      // The token may already be dead — logging out locally is enough.
    }
    storeToken(null);
    setUser(null);
  }, []);

  const value = useMemo(
    () => ({ user, loading, login, logout, refreshUser }),
    [user, loading, login, logout, refreshUser],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error("useAuth must be used inside AuthProvider");
  }
  return context;
}
