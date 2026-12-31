import { createContext, ReactNode, useCallback, useContext, useEffect, useMemo, useState } from "react";

import { api, onUnauthorized, setAuthToken } from "@/src/api";
import { queryClient } from "@/src/query-client";
import { storage } from "@/src/utils/storage";

export type User = {
  id: number;
  username: string;
  email: string;
  balance_tzs: number;
  role: string;
  status: string;
  language: string;
  timezone: number;
  email_verified: boolean;
  notification_prefs: Record<string, boolean>;
  has_api_key: boolean;
  created_at: string;
};

type AuthState = {
  ready: boolean;
  token: string | null;
  user: User | null;
  sessionExpired: boolean;
  signIn: (identity: string, password: string) => Promise<void>;
  signUp: (data: { username: string; email: string; password: string; password_confirmation: string; referral_code?: string; language?: string }) => Promise<boolean>;
  signOut: () => Promise<void>;
  setUser: (u: User) => void;
  saveToken: (t: string) => Promise<void>;
  refreshUser: () => Promise<void>;
  dismissExpired: () => void;
};

const TOKEN_KEY = "auth_token";
const AuthContext = createContext<AuthState | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [ready, setReady] = useState(false);
  const [token, setToken] = useState<string | null>(null);
  const [user, setUser] = useState<User | null>(null);
  const [sessionExpired, setSessionExpired] = useState(false);

  const saveToken = useCallback(async (t: string) => {
    setAuthToken(t);
    setToken(t);
    await storage.secureSet(TOKEN_KEY, t);
  }, []);

  const clear = useCallback(async () => {
    setAuthToken(null);
    setToken(null);
    setUser(null);
    queryClient.clear();
    await storage.secureRemove(TOKEN_KEY);
  }, []);

  useEffect(() => {
    onUnauthorized(() => {
      setSessionExpired(true);
      clear();
    });
    (async () => {
      const saved = await storage.secureGet(TOKEN_KEY, null);
      if (saved) {
        setAuthToken(saved);
        try {
          const res = await api<{ user: User }>("/me");
          setToken(saved);
          setUser(res.user);
        } catch (e: any) {
          if (e?.status === 0) setToken(saved); // offline: keep the session
          else await clear();
        }
      }
      setReady(true);
    })();
  }, [clear]);

  const value = useMemo<AuthState>(
    () => ({
      ready,
      token,
      user,
      sessionExpired,
      setUser,
      saveToken,
      signIn: async (identity, password) => {
        const res = await api<{ token: string; user: User }>("/login", { method: "POST", body: { email: identity, password } });
        await saveToken(res.token);
        setUser(res.user);
        setSessionExpired(false);
      },
      signUp: async (data) => {
        const res = await api<{ token: string; user: User; verification_sent: boolean }>("/register", { method: "POST", body: data });
        await saveToken(res.token);
        setUser(res.user);
        return res.verification_sent;
      },
      signOut: clear,
      refreshUser: async () => {
        const res = await api<{ user: User }>("/me");
        setUser(res.user);
      },
      dismissExpired: () => setSessionExpired(false),
    }),
    [ready, token, user, sessionExpired, saveToken, clear],
  );

  // Hold every screen (and its queries) until the saved session has been restored.
  return <AuthContext.Provider value={value}>{ready ? children : null}</AuthContext.Provider>;
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error("useAuth must be used inside AuthProvider");
  return ctx;
}
