"use client";

import { useQueryClient } from "@tanstack/react-query";
import { useEffect } from "react";

/*
  Real-time updates over Socket.IO (blueprint: channels user:{id} and
  dashboard:{scope}). Enabled when NEXT_PUBLIC_REALTIME=on, i.e. once the
  NestJS API is serving /socket.io. Until then the queries poll.
*/

export function useRealtime(userId: string | undefined, token: () => string | null) {
  const qc = useQueryClient();
  useEffect(() => {
    if (!userId || process.env.NEXT_PUBLIC_REALTIME !== "on") return;
    let socket: { disconnect(): void } | undefined;
    let cancelled = false;
    import("socket.io-client").then(({ io }) => {
      if (cancelled) return;
      const s = io({ path: "/socket.io", auth: { token: token() } });
      s.on("notification", () => qc.invalidateQueries({ queryKey: ["notifications"] }));
      s.on("dashboard", () => qc.invalidateQueries({ queryKey: ["dashboard"] }));
      s.on("application", (id: string) => qc.invalidateQueries({ queryKey: ["applications", "detail", id] }));
      socket = s;
    });
    return () => {
      cancelled = true;
      socket?.disconnect();
    };
  }, [userId, token, qc]);
}
