"use client";

import { ClockClockwiseIcon, FlowArrowIcon, ShieldCheckIcon, SlidersHorizontalIcon, TimerIcon, UsersThreeIcon } from "@phosphor-icons/react/dist/ssr";
import { STAGE_LABEL } from "@flowpilot/shared";
import Link from "next/link";
import { RouteChip } from "@/components/applications/StageTimeline";
import { PageHeader } from "@/components/paper/marks";
import { useMe } from "@/lib/auth";
import { fmtDate } from "@/lib/format";
import { useRoutes, useSlaRules, useUsers } from "@/lib/hooks/queries";

/** Admin configures the system but cannot approve, return or decide on any application. */
export default function AdminHome() {
  const me = useMe();
  const routes = useRoutes();
  const rules = useSlaRules();
  const users = useUsers();
  const cards = [
    { href: "/admin/workflows", Icon: FlowArrowIcon, title: "Workflow builder", body: `${routes.data?.length ?? "–"} active routes, versioned` },
    { href: "/admin/sla-rules", Icon: TimerIcon, title: "SLA & escalation", body: `${rules.data?.length ?? "–"} rule sets, 3 escalation levels each` },
    { href: "/admin/scores", Icon: SlidersHorizontalIcon, title: "Score weights", body: "Delay risk and compliance score" },
    { href: "/admin/users", Icon: UsersThreeIcon, title: "Users", body: `${users.data?.filter((u) => u.isActive).length ?? "–"} active logins` },
    { href: "/admin/clock", Icon: ClockClockwiseIcon, title: "Demo clock", body: me.clockOffsetDays ? `Moved +${me.clockOffsetDays} days · ${fmtDate(me.now)}` : "Real time" },
    { href: "/admin/audit", Icon: ShieldCheckIcon, title: "Audit trail", body: "Every configuration change, hash-chained" },
  ];
  return (
    <div className="space-y-10">
      <PageHeader
        kicker="Admin console"
        title={`Namaste, ${me.user.name.split(" ")[0]}.`}
        lede="Everything AICTE might change lives here as configuration: routes, timelines, escalation levels and score weights. Admins configure; they never decide cases."
      />
      <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {cards.map(({ href, Icon, title, body }) => (
          <li key={href}>
            <Link href={href} className="sheet flex h-full items-start gap-3 p-5 transition-shadow hover:shadow-lift">
              <Icon className="mt-0.5 size-6 text-ink-2" />
              <span>
                <span className="block text-[15px] font-semibold text-ink">{title}</span>
                <span className="block text-[13px] text-ink-2">{body}</span>
              </span>
            </Link>
          </li>
        ))}
      </ul>
      <section>
        <div className="caps mb-3">Current APH routes</div>
        <ul className="sheet divide-y divide-rule">
          {routes.data?.map((r) => (
            <li key={r.id} className="flex flex-wrap items-center justify-between gap-3 px-5 py-3">
              <RouteChip code={r.code} name={`${r.name} · v${r.version}`} />
              <span className="text-[13px] text-ink-2">{r.stages.map((s) => `${STAGE_LABEL[s.code]} (${s.slaDays}d)`).join(" → ")}</span>
              <span className="text-[12px] text-ink-3">{r.applicationTypes.map((t) => t.name).join(", ")}</span>
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}
