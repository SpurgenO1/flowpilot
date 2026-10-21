import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { Logo } from "@/components/brand/Logo";
import { Stamp } from "@/components/paper/marks";
import { LoginForm } from "./LoginForm";

export const metadata: Metadata = { title: "Sign in" };

export default function LoginPage() {
  return (
    <div className="grid min-h-screen lg:grid-cols-[1fr_1.1fr]">
      <aside className="relative hidden overflow-hidden bg-manila p-10 lg:flex lg:flex-col">
        <Link href="/">
          <Logo />
        </Link>
        <div className="my-auto max-w-md">
          <p className="display text-[2.4rem] leading-[1.12] text-ink">
            A file should never be <span className="italic">“pending”</span> without a reason, a name and a date.
          </p>
          <p className="hand mt-6 text-[22px] !text-manila-ink">— the one rule FlowPilot is built on</p>
        </div>
        <div className="pointer-events-none absolute right-[-60px] bottom-[-30px] w-[380px] rotate-[-8deg]" aria-hidden>
          {[0, 1, 2].map((i) => (
            <div
              key={i}
              className="absolute right-0 bottom-0 h-[220px] w-[340px] rounded-[6px] border border-manila-2 bg-[#efe5cc] shadow-paper"
              style={{ transform: `translate(${-i * 14}px, ${-i * 18}px) rotate(${i * 3}deg)` }}
            />
          ))}
          <div className="absolute right-28 bottom-32">
            <Stamp tone="ok" tilt={-12} className="!text-[16px]">
              Approved
            </Stamp>
          </div>
        </div>
        <p className="relative z-10 mt-auto text-[12px] text-manila-ink">SIH26262 · AICTE Regulation Bureau · prototype with fictional data</p>
      </aside>

      <main className="flex items-center justify-center px-4 py-12 md:px-10">
        <div className="w-full max-w-[500px]">
          <Link href="/" className="lg:hidden">
            <Logo />
          </Link>
          <h1 className="display mt-8 text-[2.2rem] leading-tight text-ink lg:mt-0">Sign in to FlowPilot</h1>
          <p className="mt-2 text-[15px] text-ink-2">Every role gets its own desk and sees only its own scope.</p>
          <div className="mt-8">
            <Suspense fallback={<div className="h-[520px]" />}>
              <LoginForm />
            </Suspense>
          </div>
        </div>
      </main>
    </div>
  );
}
