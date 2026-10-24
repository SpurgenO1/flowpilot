import { ApiErrorBody, RefreshResponse } from "@flowpilot/shared";
import type { z } from "zod";

/*
  API client. The browser only ever talks to /api/v1 on its own origin
  (nginx → NestJS in production). Responses are checked against the shared
  Zod schemas, so a contract mismatch shows up as a clear error, not a blank screen.
*/

const BASE = "/api/v1";
const SERVER_DOWN = "The FlowPilot server isn't answering. Check that the API is running (pnpm dev), then try again.";

let accessToken: string | null = null;
let refreshing: Promise<boolean> | null = null;

export const setAccessToken = (t: string | null) => {
  accessToken = t;
};
export const hasAccessToken = () => !!accessToken;

export class ApiError extends Error {
  constructor(
    public status: number,
    message: string,
    public code?: string,
    public details?: unknown,
  ) {
    super(message);
  }
}

/** Swap the httpOnly refresh cookie for a new access token. Concurrent callers share one request. */
export function refreshSession(): Promise<boolean> {
  refreshing ??= fetch(`${BASE}/auth/refresh`, { method: "POST", credentials: "include" })
    .then(async (res) => {
      if (!res.ok) return false;
      setAccessToken(RefreshResponse.parse(await res.json()).accessToken);
      return true;
    })
    .catch(() => false)
    .finally(() => {
      refreshing = null;
    });
  return refreshing;
}

type Options<S extends z.ZodType | undefined> = {
  method?: "GET" | "POST" | "PUT" | "PATCH" | "DELETE";
  body?: unknown;
  form?: FormData;
  schema?: S;
  query?: Record<string, string | number | boolean | undefined | null>;
};

export async function api<S extends z.ZodType | undefined = undefined>(
  path: string,
  opts: Options<S> = {},
): Promise<S extends z.ZodType ? z.infer<S> : unknown> {
  const qs = opts.query
    ? "?" +
      new URLSearchParams(
        Object.entries(opts.query)
          .filter(([, v]) => v !== undefined && v !== null && v !== "")
          .map(([k, v]) => [k, String(v)]),
      ).toString()
    : "";

  const send = () =>
    fetch(`${BASE}${path}${qs}`, {
      method: opts.method ?? "GET",
      credentials: "include",
      headers: {
        ...(accessToken ? { Authorization: `Bearer ${accessToken}` } : {}),
        ...(opts.body !== undefined ? { "Content-Type": "application/json" } : {}),
      },
      body: opts.form ?? (opts.body !== undefined ? JSON.stringify(opts.body) : undefined),
    });

  let res = await send().catch(() => null);
  if (res?.status === 401 && !path.startsWith("/auth/") && (await refreshSession())) res = await send().catch(() => null);
  if (!res) throw new ApiError(0, SERVER_DOWN, "UNREACHABLE");

  if (!res.ok) {
    const raw = await res.json().catch(() => null);
    const parsed = ApiErrorBody.safeParse(raw);
    const err = parsed.success ? parsed.data : null;
    // a 5xx without the API's error body came from the proxy in front of it: the API itself is not answering
    const fallback =
      res.status >= 500 ? SERVER_DOWN
      : res.status === 429 ? (path.startsWith("/auth/") ? "Too many sign-in attempts. Wait a minute, then try again." : "Too many requests. Wait a minute, then try again.")
      : `Request failed (${res.status})`;
    throw new ApiError(res.status, err?.message ?? fallback, err?.code ?? (res.status >= 500 ? "UNREACHABLE" : undefined), err?.details);
  }
  const data = await res.json();
  if (!opts.schema) return data;
  const out = opts.schema.safeParse(data);
  if (!out.success) {
    console.error(`[api] ${path} did not match the shared schema`, out.error.issues);
    throw new ApiError(502, `The API response for ${path} did not match the shared contract`, "CONTRACT");
  }
  return out.data as never;
}

/** Download a file endpoint (CSV reports) with the current token. */
export async function download(path: string, fileName: string) {
  const go = () => fetch(`${BASE}${path}`, { credentials: "include", headers: accessToken ? { Authorization: `Bearer ${accessToken}` } : {} });
  let res = await go();
  if (res.status === 401 && (await refreshSession())) res = await go();
  if (!res.ok) {
    const raw = await res.json().catch(() => null);
    throw new ApiError(res.status, raw?.message ?? "Download failed", raw?.code);
  }
  const url = URL.createObjectURL(await res.blob());
  const a = document.createElement("a");
  a.href = url;
  a.download = fileName;
  a.click();
  URL.revokeObjectURL(url);
}
