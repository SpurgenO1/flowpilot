import { HttpError } from "./core";
import type { Db, UserRow } from "./db";

/*
  Mock of modules/auth. The real API signs JWTs and hashes passwords with
  bcrypt; here the access token is an unsigned base64 payload, good enough to
  exercise the web app's token + refresh-cookie flow end to end.
*/

const ACCESS_TTL_MS = 15 * 60 * 1000;
export const REFRESH_COOKIE = "fp_refresh";

const b64 = (s: string) => Buffer.from(s).toString("base64url");

export function issueAccessToken(user: UserRow) {
  return `${b64(JSON.stringify({ sub: user.id, role: user.role, exp: Date.now() + ACCESS_TTL_MS }))}.mock`;
}

export function userFromToken(db: Db, header: string | null): UserRow | null {
  const token = header?.startsWith("Bearer ") ? header.slice(7) : null;
  if (!token) return null;
  try {
    const payload = JSON.parse(Buffer.from(token.split(".")[0], "base64url").toString()) as { sub: string; exp: number };
    if (payload.exp < Date.now()) return null;
    const user = db.users.find((u) => u.id === payload.sub);
    return user?.isActive ? user : null;
  } catch {
    return null;
  }
}

export function login(db: Db, email: string, password: string) {
  const user = db.users.find((u) => u.email.toLowerCase() === email.toLowerCase());
  if (!user || user.password !== password || !user.isActive) throw new HttpError(401, "That email and password don't match", "BAD_CREDENTIALS");
  return user;
}

export function userFromRefresh(db: Db, cookie: string | undefined) {
  const user = cookie ? db.users.find((u) => u.id === cookie) : null;
  if (!user?.isActive) throw new HttpError(401, "Your session has ended. Please sign in again.", "NO_SESSION");
  return user;
}
