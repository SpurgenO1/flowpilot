"use client";

import { ArrowRightIcon, CheckIcon } from "@phosphor-icons/react/dist/ssr";
import { LoginBody, PORTAL, PORTAL_ACCESS } from "@flowpilot/shared";
import { useRouter, useSearchParams } from "next/navigation";
import { useState } from "react";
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
  const { login } = useAuth();
  const [email, setEmail] = useState(params.get("email") ?? DEMO_ACCOUNTS[1].email);
  const [password, setPassword] = useState(DEMO_PASSWORD);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const check = LoginBody.safeParse({ email, password });

  const signIn = async (address: string, secret: string) => {
    setBusy(true);
    setError(null);
    try {
      const user = await login(address, secret);
      const next = params.get("next");
      router.push(next && PORTAL_ACCESS[user.role].some((p) => next.startsWith(p)) ? next : PORTAL[user.role]);
    } catch (err) {
      setError((err as ApiError).message);
      setBusy(false);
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
      <fieldset disabled={busy}>
        <legend className="caps mb-3">Demo accounts · click one to sign in</legend>
        <div className="grid gap-2 sm:grid-cols-2">
          {DEMO_ACCOUNTS.map((a) => {
            const on = email === a.email;
            return (
              <button
                type="button"
                key={a.email}
                onClick={() => {
                  setEmail(a.email);
                  setPassword(DEMO_PASSWORD);
                  void signIn(a.email, DEMO_PASSWORD);
                }}
                aria-pressed={on}
                className={cn(
                  "group flex items-center gap-3 rounded-[5px] border p-2.5 text-left transition-all disabled:cursor-wait",
                  on ? "border-ink bg-sheet shadow-paper" : "border-rule hover:border-ink hover:bg-sheet",
                  a.role === "ADMIN" && "sm:col-span-2",
                )}
              >
                <Avatar name={a.name} size={30} />
                <span className="min-w-0 flex-1 leading-tight">
                  <span className="block truncate text-[13px] font-medium text-ink">{a.title}</span>
                  <span className="block truncate text-[12px] text-ink-3">{on && busy ? "Opening the desk…" : a.name}</span>
                </span>
                {on && !busy ? (
                  <CheckIcon weight="bold" className="size-4 shrink-0" />
                ) : (
                  <ArrowRightIcon weight="bold" className="size-4 shrink-0 text-ink-3 opacity-0 transition-opacity group-hover:opacity-100" />
                )}
              </button>
            );
          })}
        </div>
      </fieldset>

      <div className="mt-6 space-y-3">
        <div>
          <Label htmlFor="email" className="text-[13px]">Official email</Label>
          <Input id="email" className="mt-1.5" type="email" autoComplete="username" value={email} onChange={(e) => setEmail(e.target.value)} />
        </div>
        <div>
          <Label htmlFor="password" className="text-[13px]">Password</Label>
          <Input id="password" className="mt-1.5" type="password" autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} />
        </div>
      </div>
      {error && <p className="mt-3 rounded-[4px] bg-tape-wash px-3 py-2 text-[13px] text-tape">{error}</p>}
      <Button type="submit" size="lg" className="mt-6 w-full" disabled={busy}>
        {busy ? "Opening your desk…" : "Sign in"} {!busy && <ArrowRightIcon weight="bold" />}
      </Button>
      <p className="mt-3 text-center text-[12px] text-ink-3">
        Every demo account uses the password <span className="font-mono text-ink-2">{DEMO_PASSWORD}</span>. Click a role above, or type an email and sign in.
      </p>
    </form>
  );
}
