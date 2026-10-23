"use client";

import { ArrowRightIcon, CircleNotchIcon, SignOutIcon } from "@phosphor-icons/react/dist/ssr";
import { LoginBody, PORTAL, PORTAL_ACCESS, ROLE_LABEL } from "@flowpilot/shared";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useLayoutEffect, useState } from "react";
import { Avatar } from "@/components/paper/marks";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { ApiError } from "@/lib/api";
import { DEMO_ACCOUNTS, DEMO_PASSWORD, useAuth } from "@/lib/auth";
import { cn } from "@/lib/utils";

export function LoginForm() {
  const params = useSearchParams();
  const router = useRouter();
  const { me, login, logout } = useAuth();
  const [email, setEmail] = useState(params.get("email") ?? DEMO_ACCOUNTS[1].email);
  const [password, setPassword] = useState(DEMO_PASSWORD);
  const [error, setError] = useState<string | null>(null);
  /** the account being signed in to, so only its card shows the spinner */
  const [pending, setPending] = useState<string | null>(null);
  const busy = pending !== null;
  const check = LoginBody.safeParse({ email, password });

  // Next keeps this page alive (hidden) after you leave it. Reset the form on the way out, so coming back
  // to switch roles finds it ready instead of still "signing in".
  useLayoutEffect(
    () => () => {
      setPending(null);
      setError(null);
    },
    [],
  );

  const signIn = async (address: string, secret: string) => {
    setPending(address);
    setError(null);
    try {
      const user = await login(address, secret);
      const next = params.get("next");
      router.push(next && PORTAL_ACCESS[user.role].some((p) => next.startsWith(p)) ? next : PORTAL[user.role]);
    } catch (err) {
      setError((err as ApiError).message);
      setPending(null);
    }
  };

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        if (!check.success) return setError(check.error.issues[0]?.message ?? "Check the form");
        void signIn(email, password);
      }}
    >
      {me && (
        <div className="sheet mb-6 flex flex-wrap items-center gap-3 p-3.5">
          <Avatar name={me.user.name} size={34} />
          <div className="min-w-0 flex-1 leading-tight">
            <div className="caps !text-[10px]">Signed in</div>
            <div className="truncate text-[14px] font-medium text-ink">{me.user.name}</div>
            <div className="truncate text-[12px] text-ink-3">{ROLE_LABEL[me.user.role]}</div>
          </div>
          <div className="flex gap-1.5">
            <Button type="button" variant="ghost" size="sm" onClick={() => void logout()} disabled={busy}>
              <SignOutIcon /> Sign out
            </Button>
            <Button asChild size="sm">
              <Link href={PORTAL[me.user.role]}>
                Back to my desk <ArrowRightIcon weight="bold" />
              </Link>
            </Button>
          </div>
        </div>
      )}

      <fieldset disabled={busy}>
        <legend className="caps mb-3">{me ? "Switch role · click one to sign in as them" : "Demo accounts · click one to sign in"}</legend>
        <div className="grid gap-2 sm:grid-cols-2">
          {DEMO_ACCOUNTS.map((a) => {
            const loading = pending === a.email;
            const current = me?.user.email === a.email;
            return (
              <button
                type="button"
                key={a.email}
                onClick={() => {
                  setEmail(a.email);
                  setPassword(DEMO_PASSWORD);
                  // already this person: just go back to the desk
                  if (current) router.push(PORTAL[a.role]);
                  else void signIn(a.email, DEMO_PASSWORD);
                }}
                aria-busy={loading}
                className={cn(
                  "group flex items-center gap-3 rounded-[5px] border p-2.5 text-left transition-all",
                  "hover:border-ink hover:bg-sheet hover:shadow-paper focus-visible:border-ink focus-visible:outline-none",
                  "disabled:cursor-wait disabled:hover:shadow-none",
                  loading ? "border-ink bg-sheet shadow-paper" : current ? "border-ink/60 bg-sheet" : "border-rule",
                  busy && !loading && "opacity-50",
                  a.role === "ADMIN" && "sm:col-span-2",
                )}
              >
                <Avatar name={a.name} size={30} />
                <span className="min-w-0 flex-1 leading-tight">
                  <span className="block truncate text-[13px] font-medium text-ink">{a.title}</span>
                  <span className="block truncate text-[12px] text-ink-3">{loading ? "Opening the desk…" : a.name}</span>
                </span>
                {loading ? (
                  <CircleNotchIcon weight="bold" className="size-4 shrink-0 animate-spin" />
                ) : current ? (
                  <span className="shrink-0 rounded-[3px] bg-ok-wash px-1.5 py-0.5 text-[11px] font-medium text-ok-ink">You</span>
                ) : (
                  <ArrowRightIcon weight="bold" className="size-4 shrink-0 text-ink-3 opacity-0 transition-opacity group-hover:opacity-100 group-focus-visible:opacity-100" />
                )}
              </button>
            );
          })}
        </div>
      </fieldset>

      {error && (
        <p role="alert" className="mt-4 rounded-[4px] bg-tape-wash px-3 py-2 text-[13px] text-tape">
          {error}
        </p>
      )}

      <div className="my-6 flex items-center gap-3 text-[12px] text-ink-3">
        <span className="h-px flex-1 bg-rule" />
        or sign in with an email
        <span className="h-px flex-1 bg-rule" />
      </div>

      <div className="space-y-3">
        <div>
          <Label htmlFor="email" className="text-[13px]">Official email</Label>
          <Input id="email" className="mt-1.5" type="email" autoComplete="username" value={email} onChange={(e) => setEmail(e.target.value)} />
        </div>
        <div>
          <Label htmlFor="password" className="text-[13px]">Password</Label>
          <Input id="password" className="mt-1.5" type="password" autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} />
        </div>
      </div>
      <Button type="submit" size="lg" className="mt-6 w-full" disabled={busy}>
        {pending === email ? (
          <>
            <CircleNotchIcon weight="bold" className="animate-spin" /> Opening your desk…
          </>
        ) : (
          <>
            Sign in <ArrowRightIcon weight="bold" />
          </>
        )}
      </Button>
      <p className="mt-3 text-center text-[12px] text-ink-3">
        Every demo account uses the password <span className="font-mono text-ink-2">{DEMO_PASSWORD}</span>.
      </p>
    </form>
  );
}
