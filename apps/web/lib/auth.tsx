"use client";

import { LoginResponse, Me, PORTAL, type Role, type User } from "@flowpilot/shared";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import { api, hasAccessToken, refreshSession, setAccessToken } from "./api";

/*
  Session handling. The access token lives in memory only; the API keeps a
  refresh token in an httpOnly cookie. `fp_role` is a plain cookie the web
  app sets so proxy.ts can route people to their portal. It grants nothing:
  the API checks the role on every request.
*/

export const ROLE_COOKIE = "fp_role";

/** One demo account per role (blueprint: demo plan). The seed creates these. */
export const DEMO_ACCOUNTS: { role: Role; email: string; name: string; title: string }[] = [
  { role: "INSTITUTION", email: "nodal@kaveri.demo", name: "Kaveri College of Engineering", title: "Institution portal" },
  { role: "SCRUTINY_OFFICER", email: "ananya.iyer@aicte.demo", name: "Ananya Iyer", title: "Scrutiny Officer · Southern" },
  { role: "REGIONAL_OFFICER", email: "rd.southern@aicte.demo", name: "Dr. S. Raghavan", title: "Regional Director · Southern" },
  { role: "EVC_MEMBER", email: "k.subramanian@evc.demo", name: "Dr. K. Subramanian", title: "EVC Member" },
  { role: "COMMITTEE_MEMBER", email: "rekha.menon@aicte.demo", name: "Prof. Rekha Menon", title: "SAC / SHC Member" },
  { role: "BUREAU_HEAD", email: "head.rb@aicte.demo", name: "Dr. Meera Kulkarni", title: "Head, Regulation Bureau" },
  { role: "ADMIN", email: "admin@aicte.demo", name: "Vikram Sethi", title: "Workflow Administrator" },
];

/** Every seeded demo account uses this password (DEMO_PASSWORD in apps/api). All accounts are fictional. */
export const DEMO_PASSWORD = process.env.NEXT_PUBLIC_DEMO_PASSWORD || "FlowPilot@2026";

interface AuthState {
  me: Me | undefined;
  status: "loading" | "authed" | "anon";
  login: (email: string, password: string) => Promise<User>;
  logout: () => Promise<void>;
}

const AuthContext = createContext<AuthState | null>(null);

function setRoleCookie(role: Role | null) {
  document.cookie = role ? `${ROLE_COOKIE}=${role}; path=/; samesite=lax; max-age=604800` : `${ROLE_COOKIE}=; path=/; max-age=0`;
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const qc = useQueryClient();
  const [ready, setReady] = useState(false);
  // The token lives outside React. Bump this on sign-in and sign-out so the "me" query re-reads it.
  const [, setSession] = useState(0);

  useEffect(() => {
    if (hasAccessToken()) {
      queueMicrotask(() => setReady(true));
      return;
    }
    refreshSession().finally(() => setReady(true));
  }, []);

  const meQuery = useQuery({
    queryKey: ["me"],
    queryFn: () => api("/auth/me", { schema: Me }),
    enabled: ready && hasAccessToken(),
    retry: false,
    staleTime: 30_000,
  });

  const login = useCallback(
    async (email: string, password: string) => {
      const res = await api("/auth/login", { method: "POST", body: { email, password }, schema: LoginResponse });
      setAccessToken(res.accessToken);
      setRoleCookie(res.user.role);
      qc.clear();
      setReady(true);
      setSession((n) => n + 1);
      await qc.fetchQuery({ queryKey: ["me"], queryFn: () => api("/auth/me", { schema: Me }) });
      return res.user;
    },
    [qc],
  );

  const logout = useCallback(async () => {
    await api("/auth/logout", { method: "POST" }).catch(() => null);
    setAccessToken(null);
    setRoleCookie(null);
    qc.clear();
    setSession((n) => n + 1);
  }, [qc]);

  const status: AuthState["status"] = meQuery.data ? "authed" : !ready || meQuery.isLoading ? "loading" : "anon";
  const value = useMemo(() => ({ me: meQuery.data, status, login, logout }), [meQuery.data, status, login, logout]);
  return <AuthContext value={value}>{children}</AuthContext>;
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error("useAuth must be used inside AuthProvider");
  return ctx;
}

/** The current user. Only call inside a portal (PortalShell waits for the session). */
export function useMe(): Me {
  const { me } = useAuth();
  if (!me) throw new Error("useMe called before the session loaded");
  return me;
}

/** "Now" on the API's (possibly simulated) clock. */
export const useNow = () => useMe().now;

export const portalFor = (role: Role) => PORTAL[role];
