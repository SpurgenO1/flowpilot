"use client";

import { BellIcon, ChatTextIcon, EnvelopeSimpleIcon } from "@phosphor-icons/react/dist/ssr";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { useMarkAllRead, useMarkRead } from "@/lib/hooks/actions";
import { useNotifications } from "@/lib/hooks/queries";
import { fmtShort, fmtTime } from "@/lib/format";
import { cn } from "@/lib/utils";

const ICON = { IN_APP: BellIcon, EMAIL: EnvelopeSimpleIcon, SMS: ChatTextIcon };

/** In-app notifications (Socket.IO channel user:{id}; polls until the socket is connected). */
export function NotificationBell({ caseBase }: { caseBase: string }) {
  const { data } = useNotifications();
  const markRead = useMarkRead();
  const markAll = useMarkAllRead();
  const items = data?.items.filter((n) => n.channel === "IN_APP") ?? [];

  return (
    <Popover>
      <PopoverTrigger asChild>
        <Button variant="ghost" size="icon" className="relative" aria-label={`Notifications, ${data?.unread ?? 0} unread`}>
          <BellIcon className="size-5" />
          {!!data?.unread && (
            <span className="absolute top-1 right-1 flex h-4 min-w-4 items-center justify-center rounded-full bg-tape px-1 font-mono text-[10px] text-white">
              {data.unread > 99 ? "99+" : data.unread}
            </span>
          )}
        </Button>
      </PopoverTrigger>
      <PopoverContent align="end" className="w-[380px] border-rule bg-sheet p-0 shadow-lift">
        <div className="flex items-center justify-between border-b border-rule px-4 py-2.5">
          <span className="caps">Notifications</span>
          {!!data?.unread && (
            <button className="text-[12px] text-ink-2 hover:text-ink" onClick={() => markAll.mutate()}>
              Mark all read
            </button>
          )}
        </div>
        <ul className="scrollbar-thin max-h-[420px] divide-y divide-rule overflow-y-auto">
          {items.length === 0 && <li className="hand px-4 py-8 text-center text-[20px]">Nothing new. Enjoy the quiet.</li>}
          {items.slice(0, 30).map((n) => {
            const Icon = ICON[n.channel];
            const body = (
              <div className="flex gap-3 px-4 py-3">
                <span className={cn("mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-full", n.level >= 2 ? "bg-tape-wash text-tape" : "bg-sheet-2 text-ink-2")}>
                  <Icon className="size-3.5" />
                </span>
                <div className="min-w-0 flex-1">
                  <div className={cn("text-[13px] leading-snug", n.readAt ? "text-ink-2" : "font-medium text-ink")}>{n.subject}</div>
                  <div className="mt-0.5 line-clamp-2 text-[12px] text-ink-3">{n.body}</div>
                  <div className="mt-1 font-mono text-[10px] text-ink-3">
                    {fmtShort(n.sentAt)}, {fmtTime(n.sentAt)}
                    {n.level > 0 && <span className="ml-2 font-semibold text-tape">L{n.level}</span>}
                  </div>
                </div>
                {!n.readAt && <span className="mt-1.5 h-2 w-2 shrink-0 rounded-full bg-blue" aria-label="unread" />}
              </div>
            );
            return (
              <li key={n.id} className="hover:bg-sheet-2">
                {n.applicationId ? (
                  <Link href={`${caseBase}/${n.applicationId}`} onClick={() => !n.readAt && markRead.mutate(n.id)}>
                    {body}
                  </Link>
                ) : (
                  <button className="w-full text-left" onClick={() => !n.readAt && markRead.mutate(n.id)}>
                    {body}
                  </button>
                )}
              </li>
            );
          })}
        </ul>
      </PopoverContent>
    </Popover>
  );
}
