"use client";

import { ArrowRightIcon, ChatTextIcon, EnvelopeSimpleIcon, PlusIcon } from "@phosphor-icons/react/dist/ssr";
import { CHANNEL_LABEL, DOC_TYPE_LABEL, STAGE_LABEL, STATUS_LABEL, type Blocker, type NotificationChannel } from "@flowpilot/shared";
import Link from "next/link";
import { StageTimeline } from "@/components/applications/StageTimeline";
import { UploadDocument } from "@/components/documents/UploadDocument";
import { Empty, Loading, RagTag, SectionHead } from "@/components/paper/marks";
import { UndertakingList } from "@/components/undertakings/UndertakingList";
import { Button } from "@/components/ui/button";
import { useMe } from "@/lib/auth";
import { fmtDate, fmtShort } from "@/lib/format";
import { useApplications, useDocuments, useInstitutions, useNotifications, useUndertakings } from "@/lib/hooks/queries";

/** "What AICTE needs from you": every open item where the institution holds the pen. */
export default function InstitutionHome() {
  const me = useMe();
  const apps = useApplications();
  const undertakings = useUndertakings();
  const docs = useDocuments();
  const inst = useInstitutions().data?.[0];
  const notes = useNotifications();

  const active = (apps.data?.items ?? []).filter((a) => ["IN_STAGE", "RETURNED", "DECISION_PENDING"].includes(a.status));
  const returned = active.filter((a) => a.status === "RETURNED");
  const openUndertakings = (undertakings.data ?? []).filter((u) => ["PENDING", "OVERDUE", "REJECTED"].includes(u.status) && u.daysToDue <= 30);
  const expiring = (docs.data ?? []).filter((d) => d.verifiedAt && d.validity && d.validity.status !== "RENEWED" && (d.validity.daysLeft ?? 999) <= 90);
  const pending = (docs.data ?? []).filter((d) => !d.verifiedAt && d.validity?.renewsDocumentId);
  // one line per message, listing every channel it went out on
  const messages = [
    ...(notes.data?.items ?? [])
      .reduce((acc, n) => {
        const key = `${n.subject}|${n.sentAt.slice(0, 16)}`;
        const m = acc.get(key) ?? { key, subject: n.subject, sentAt: n.sentAt, channels: [] as NotificationChannel[] };
        m.channels.push(n.channel);
        return acc.set(key, m);
      }, new Map<string, { key: string; subject: string; sentAt: string; channels: NotificationChannel[] }>())
      .values(),
  ];
  const todo = returned.length + openUndertakings.length + expiring.filter((d) => !pending.some((p) => p.validity?.renewsDocumentId === d.id)).length;

  if (apps.isLoading) return <Loading rows={4} />;
  return (
    <div className="space-y-10">
      <div className="flex flex-col gap-4 md:flex-row md:items-end md:justify-between">
        <div className="max-w-2xl">
          <div className="caps mb-2">AICTE institution portal · {me.scope.label}</div>
          <h1 className="display text-[2.2rem] leading-tight text-ink md:text-[2.6rem]">Namaste, {me.scope.institutionName}.</h1>
          <p className="mt-2 text-[16px] leading-relaxed text-ink-2">
            {todo ? (
              <>
                AICTE is waiting on <span className="marker font-medium text-ink">{todo} thing{todo > 1 ? "s" : ""} from you</span>. Each one says exactly what to upload.
              </>
            ) : (
              "Nothing is waiting on you. AICTE will tell you here, by email and by SMS if that changes."
            )}
          </p>
        </div>
        <Button asChild>
          <Link href="/institution/applications/new">
            <PlusIcon /> New application
          </Link>
        </Button>
      </div>

      <div className="grid gap-8 lg:grid-cols-[1.5fr_1fr]">
        <div className="space-y-10">
          {returned.map((a) => (
            <section key={a.id} className="rounded-[5px] border-l-[3px] border-late bg-late-wash/50 p-5">
              <div className="caps !text-late-ink">Returned for corrections · {a.appNo}</div>
              <p className="display mt-1.5 text-[1.1rem] text-ink">{(a.topBlocker as Blocker | null)?.explanation ?? "AICTE asked for corrections."}</p>
              <Button asChild size="sm" className="mt-3">
                <Link href={`/institution/applications/${a.id}`}>
                  Fix and resubmit <ArrowRightIcon />
                </Link>
              </Button>
            </section>
          ))}

          <section>
            <SectionHead kicker="Due within 30 days" title="Undertakings" />
            <div className="sheet mt-4 px-5 py-1">
              {openUndertakings.length ? <UndertakingList items={openUndertakings} mode="institution" /> : <Empty title="No undertakings due." />}
            </div>
          </section>

          <section>
            <SectionHead kicker="Reminders at 90, 60 and 30 days" title="Documents running out" />
            <div className="mt-4 space-y-4">
              {expiring.length === 0 && (
                <div className="sheet">
                  <Empty title="Every document is valid for more than 90 days." />
                </div>
              )}
              {expiring.map((d) => {
                const uploaded = pending.find((p) => p.validity?.renewsDocumentId === d.id);
                return (
                  <div key={d.id} className="sheet p-5">
                    <div className="flex flex-wrap items-baseline justify-between gap-2">
                      <span className="text-[15px] font-semibold text-ink">{DOC_TYPE_LABEL[d.docType]}</span>
                      <span className={(d.validity?.daysLeft ?? 0) < 0 ? "text-[13px] font-medium text-crit-ink" : "text-[13px] text-late-ink"}>
                        {(d.validity?.daysLeft ?? 0) < 0 ? `Expired on ${fmtDate(d.validity?.validUntil)}` : `Valid till ${fmtDate(d.validity?.validUntil)} · ${d.validity?.daysLeft} days left`}
                      </span>
                    </div>
                    <div className="mt-3">
                      {uploaded ? (
                        <p className="text-[13px] text-ok-ink">Renewal {uploaded.fileName} is with AICTE for verification.</p>
                      ) : (
                        <UploadDocument compact docType={d.docType} renewsDocumentId={d.id} prompt={`Drop the renewed ${DOC_TYPE_LABEL[d.docType].toLowerCase()} here`} />
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </section>

          <section>
            <SectionHead
              kicker="Where your files are"
              title="Applications in progress"
              action={
                <Link href="/institution/applications" className="link-ink text-[13px] text-ink-2">
                  All applications
                </Link>
              }
            />
            <ul className="mt-4 space-y-3">
              {active.length === 0 && (
                <li className="sheet">
                  <Empty title="No applications in progress." />
                </li>
              )}
              {active.map((a) => (
                <li key={a.id}>
                  <Link href={`/institution/applications/${a.id}`} className="sheet block p-5 transition-shadow hover:shadow-lift">
                    <div className="flex flex-wrap items-baseline justify-between gap-2">
                      <span className="text-[15px] font-semibold text-ink">{a.applicationType.name}</span>
                      <span className="font-mono text-[11px] text-ink-3">{a.appNo}</span>
                    </div>
                    <div className="mt-1 text-[13px] text-ink-2">
                      {STATUS_LABEL[a.status]}
                      {a.currentStage && a.status !== "RETURNED" && <> · at {STAGE_LABEL[a.currentStage]} since {fmtShort(a.stageEnteredAt)}</>}
                    </div>
                    <StageTimeline className="mt-5 max-w-xl" routeCode={a.route.code} stages={a.route.stages} current={a.currentStage} status={a.status} blocked={a.openBlockers.blocking > 0} />
                  </Link>
                </li>
              ))}
            </ul>
          </section>
        </div>

        <aside className="space-y-5">
          {inst && (
            <div className="sheet p-5">
              <div className="caps">Your compliance score</div>
              <div className="mt-2 flex items-baseline gap-3">
                <span className="text-[2.6rem] leading-none font-semibold text-ink">{inst.complianceScore}</span>
                <RagTag rag={inst.rag} />
              </div>
              <ul className="mt-4 space-y-1.5 text-[13px]">
                {inst.deductions.map((d) => (
                  <li key={d.label} className="flex justify-between gap-3">
                    <span className="text-ink-2">
                      {d.label} <span className="text-ink-3">({d.count} × {d.each})</span>
                    </span>
                    <span className={d.points ? "num font-medium text-tape" : "num text-ink-3"}>−{d.points}</span>
                  </li>
                ))}
              </ul>
              <p className="mt-4 border-t border-rule pt-3 text-[12px] text-ink-3">Starts at 100. Green from 80, amber from 50. Clearing an overdue item lifts it straight back.</p>
            </div>
          )}
          <div className="sheet p-5">
            <div className="caps mb-3">Messages from AICTE</div>
            <ul className="space-y-3">
              {messages.slice(0, 6).map((m) => {
                const Icon = m.channels.includes("SMS") ? ChatTextIcon : EnvelopeSimpleIcon;
                return (
                  <li key={m.key} className="flex gap-3 text-[13px]">
                    <Icon className="mt-0.5 size-4 shrink-0 text-ink-3" />
                    <div>
                      <div className="text-ink">{m.subject}</div>
                      <div className="text-[12px] text-ink-3">
                        {m.channels.map((c) => CHANNEL_LABEL[c].toLowerCase()).join(" · ")} · {fmtShort(m.sentAt)}
                      </div>
                    </div>
                  </li>
                );
              })}
              {!messages.length && <li className="text-[13px] text-ink-3">No messages yet.</li>}
            </ul>
          </div>
        </aside>
      </div>
    </div>
  );
}
