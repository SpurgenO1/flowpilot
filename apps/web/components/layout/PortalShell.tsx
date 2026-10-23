"use client";

import { CaretUpDownIcon, CheckIcon, ClockCounterClockwiseIcon, ListIcon, MagnifyingGlassIcon, SignOutIcon, XIcon } from "@phosphor-icons/react/dist/ssr";
import { PORTAL, PORTAL_ACCESS, ROLE_LABEL } from "@flowpilot/shared";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { Suspense, useEffect, useRef, useState, type ReactNode } from "react";
import { Logo } from "@/components/brand/Logo";
import { NotificationBell } from "@/components/notifications/NotificationBell";
import { Avatar } from "@/components/paper/marks";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Input } from "@/components/ui/input";
import { DEMO_ACCOUNTS, DEMO_PASSWORD, useAuth } from "@/lib/auth";
import { fmtDate, fmtWeekday } from "@/lib/format";
import { useApplications, useNavCounts } from "@/lib/hooks/queries";
import { cn } from "@/lib/utils";
import { CASE_BASE, NAV, PORTAL_TITLE, type Portal } from "./nav";

function NavLinks({ portal, active, onNavigate }: { portal: Portal; active: string | null; onNavigate?: () => void }) {
  const { me } = useAuth();
  const items = NAV[portal].filter((i) => !i.roles || (me && i.roles.includes(me.user.role)));
  const counts = useNavCounts(items.flatMap((i) => (i.badge ? [i.badge] : [])));
  // the most specific matching link is the active one
  const current = items
    .filter((i) => active === i.href || active?.startsWith(`${i.href}/`))
    .sort((a, b) => b.href.length - a.href.length)[0]?.href;
  return (
    <ul className="space-y-0.5">
      {items.map(({ href, label, Icon, badge }) => {
        const on = href === current;
        const count = badge ? counts[badge] : undefined;
        return (
          <li key={href}>
            <Link
              href={href}
              onClick={onNavigate}
              aria-current={on ? "page" : undefined}
              className={cn(
                "relative flex h-9 items-center gap-2.5 rounded-[5px] px-3 text-[14px] transition-colors",
                on ? "bg-sheet font-medium text-ink shadow-[0_1px_0_rgba(0,0,0,0.06)]" : "text-ink-2 hover:bg-sheet/50 hover:text-ink",
              )}
            >
              {on && <span aria-hidden className="absolute top-2 bottom-2 -left-[13px] w-[3px] rounded-r bg-tape" />}
              <Icon weight={on ? "bold" : "regular"} className="size-[18px] shrink-0" />
              <span className="truncate">{label}</span>
              {!!count && (
                <span className="ml-auto min-w-5 rounded-full bg-tape px-1.5 text-center font-mono text-[11px] leading-5 font-semibold text-white" aria-label={`${count} waiting`}>
                  {count}
                </span>
              )}
            </Link>
          </li>
        );
      })}
    </ul>
  );
}

function ActiveNavLinks(props: { portal: Portal; onNavigate?: () => void }) {
  return <NavLinks {...props} active={usePathname()} />;
}

function Sidebar({ portal, onNavigate }: { portal: Portal; onNavigate?: () => void }) {
  const { me } = useAuth();
  return (
    <div className="flex h-full flex-col bg-manila px-[13px] pt-5 pb-4">
      <Link href="/" className="px-2" onClick={onNavigate}>
        <Logo />
      </Link>
      <div className="caps mt-8 mb-2 px-3 !text-manila-ink">{PORTAL_TITLE[portal]}</div>
      <nav aria-label="Main">
        <Suspense fallback={<NavLinks portal={portal} active={null} />}>
          <ActiveNavLinks portal={portal} onNavigate={onNavigate} />
        </Suspense>
      </nav>
      {me && (
        <div className="mt-auto rounded-[4px] border border-dashed border-manila-ink/30 p-3 text-[12px] leading-snug text-manila-ink">
          <span className="hand block text-[17px] !text-manila-ink">{me.scope.label}</span>
          {ROLE_LABEL[me.user.role]} · sees {portal === "institution" ? "only its own records" : me.scope.regionName ? "this region" : "every region"}
        </div>
      )}
    </div>
  );
}

/** Staff search: finds a file by number, institution or city within the user's scope. */
function SearchBox({ caseBase }: { caseBase: string }) {
  const router = useRouter();
  const [q, setQ] = useState("");
  const [open, setOpen] = useState(false);
  const input = useRef<HTMLInputElement>(null);
  const { data } = useApplications({ q: q.trim() || undefined, limit: 6 });
  const results = q.trim() ? data?.items ?? [] : [];

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement;
      if (e.key === "/" && !["INPUT", "TEXTAREA"].includes(t.tagName)) {
        e.preventDefault();
        input.current?.focus();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  return (
    <div className="relative w-full max-w-md">
      <MagnifyingGlassIcon className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-ink-3" />
      <Input
        ref={input}
        value={q}
        onChange={(e) => {
          setQ(e.target.value);
          setOpen(true);
        }}
        onFocus={() => setOpen(true)}
        onBlur={() => setTimeout(() => setOpen(false), 150)}
        onKeyDown={(e) => {
          if (e.key === "Enter" && results[0]) {
            router.push(`${caseBase}/${results[0].id}`);
            setQ("");
            setOpen(false);
          }
        }}
        placeholder="Find a file, institution or city"
        className="pr-9 pl-9"
        aria-label="Search applications"
      />
      <kbd className="pointer-events-none absolute top-1/2 right-2.5 -translate-y-1/2 rounded border border-rule-2 px-1.5 font-mono text-[11px] text-ink-3">/</kbd>
      {open && q.trim() && (
        <div className="sheet absolute top-[calc(100%+6px)] right-0 left-0 z-40 overflow-hidden p-1 shadow-lift">
          {results.length === 0 ? (
            <p className="px-3 py-3 text-[13px] text-ink-3">No file matches “{q}”.</p>
          ) : (
            results.map((a) => (
              <Link key={a.id} href={`${caseBase}/${a.id}`} onClick={() => setQ("")} className="flex flex-col rounded-[4px] px-3 py-2 hover:bg-sheet-2">
                <span className="text-[13px] font-medium text-ink">{a.institution.name}</span>
                <span className="font-mono text-[11px] text-ink-3">
                  {a.appNo} · {a.applicationType.name} · {a.region.name}
                </span>
              </Link>
            ))
          )}
        </div>
      )}
    </div>
  );
}

/** Demo role switcher (blueprint demo step 2: switch roles). Uses the shared demo password when configured. */
function UserMenu() {
  const { me, login, logout } = useAuth();
  const router = useRouter();
  if (!me) return null;
  const switchTo = async (email: string) => {
    if (!DEMO_PASSWORD) return router.push(`/login?email=${encodeURIComponent(email)}`);
    const user = await login(email, DEMO_PASSWORD);
    router.push(PORTAL[user.role]);
  };
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <button className="flex items-center gap-2.5 rounded-[5px] py-1 pr-2 pl-1 text-left hover:bg-ink/5">
          <Avatar name={me.user.name} size={30} />
          <span className="hidden leading-tight sm:block">
            <span className="block text-[13px] font-medium text-ink">{me.user.name}</span>
            <span className="block text-[11px] text-ink-3">{me.user.title ?? ROLE_LABEL[me.user.role]}</span>
          </span>
          <CaretUpDownIcon className="size-3.5 text-ink-3" />
        </button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-72 border-rule bg-sheet">
        <DropdownMenuLabel className="caps">Switch to another demo role</DropdownMenuLabel>
        {DEMO_ACCOUNTS.map((a) => (
          <DropdownMenuItem key={a.email} onSelect={() => switchTo(a.email)} className="gap-2.5">
            <Avatar name={a.name} size={24} />
            <span className="flex-1 leading-tight">
              <span className="block text-[13px] text-ink">{a.name}</span>
              <span className="block text-[11px] text-ink-3">{a.title}</span>
            </span>
            {me.user.email === a.email && <CheckIcon weight="bold" className="size-4 text-blue" />}
          </DropdownMenuItem>
        ))}
        <DropdownMenuSeparator />
        <DropdownMenuItem
          onSelect={async () => {
            await logout();
            router.push("/login");
          }}
        >
          <SignOutIcon className="size-4" /> Sign out
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

function ClockBadge() {
  const { me } = useAuth();
  if (!me) return null;
  const simulated = me.clockOffsetDays !== 0;
  return (
    <span
      className={cn("hidden items-center gap-1.5 rounded-[4px] px-2 py-1 font-mono text-[12px] xl:inline-flex", simulated ? "bg-watch-wash text-watch-ink" : "text-ink-3")}
      title={simulated ? "The demo clock has been moved forward by the admin" : "Server date"}
    >
      {simulated && <ClockCounterClockwiseIcon weight="bold" className="size-3.5" />}
      {fmtWeekday(me.now)} · {fmtDate(me.now)}
      {simulated && <span className="font-semibold">(+{me.clockOffsetDays}d)</span>}
    </span>
  );
}

export function PortalShell({ portal, children }: { portal: Portal; children: ReactNode }) {
  const { me, status } = useAuth();
  const router = useRouter();
  const [drawer, setDrawer] = useState(false);

  useEffect(() => {
    if (status === "anon") router.replace(`/login?next=${encodeURIComponent(window.location.pathname)}`);
    if (me && !PORTAL_ACCESS[me.user.role].includes(`/${portal}`)) router.replace(PORTAL[me.user.role]);
  }, [status, me, portal, router]);

  if (!me) {
    return (
      <div className="flex min-h-screen items-center justify-center">
        <div className="text-center">
          <Logo className="opacity-70" />
          <p className="hand mt-4 text-[20px]">Fetching your files…</p>
        </div>
      </div>
    );
  }

  const caseBase = CASE_BASE[portal];
  return (
    <div className="min-h-screen lg:pl-[248px]">
      <aside className="fixed inset-y-0 left-0 z-30 hidden w-[248px] border-r border-manila-2 lg:block">
        <Sidebar portal={portal} />
      </aside>
      {drawer && (
        <div className="fixed inset-0 z-50 lg:hidden">
          <button className="absolute inset-0 bg-ink/30" aria-label="Close menu" onClick={() => setDrawer(false)} />
          <aside className="absolute inset-y-0 left-0 w-[272px] shadow-lift">
            <Button variant="ghost" size="icon-sm" onClick={() => setDrawer(false)} className="absolute top-5 right-3 z-10" aria-label="Close menu">
              <XIcon className="size-5" />
            </Button>
            <Sidebar portal={portal} onNavigate={() => setDrawer(false)} />
          </aside>
        </div>
      )}
      <header className="sticky top-0 z-20 border-b border-rule bg-paper/90 backdrop-blur-[2px]">
        <div className="flex h-16 items-center gap-3 px-4 md:px-8">
          <Button variant="ghost" size="icon-sm" className="-ml-1 lg:hidden" onClick={() => setDrawer(true)} aria-label="Open menu">
            <ListIcon className="size-5" />
          </Button>
          {portal !== "institution" && portal !== "admin" ? <SearchBox caseBase={caseBase} /> : <span className="caps">{me.scope.label}</span>}
          <div className="ml-auto flex items-center gap-1 sm:gap-2">
            <ClockBadge />
            <NotificationBell caseBase={caseBase} />
            <UserMenu />
          </div>
        </div>
      </header>
      <main className="px-4 pt-7 pb-16 md:px-8">
        <div className="mx-auto max-w-[1240px]">{children}</div>
      </main>
    </div>
  );
}
