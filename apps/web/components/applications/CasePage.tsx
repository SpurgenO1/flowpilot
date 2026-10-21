import { Suspense } from "react";
import type { Portal } from "@/components/layout/nav";
import { Loading } from "@/components/paper/marks";
import { CaseView } from "./CaseView";

/* Shared by every portal's /applications/[id] route. The id is runtime data, so it streams in under Suspense. */

async function Resolve({ params, portal }: { params: Promise<{ id: string }>; portal: Portal }) {
  const { id } = await params;
  return <CaseView id={id} portal={portal} />;
}

export function CasePage({ params, portal }: { params: Promise<{ id: string }>; portal: Portal }) {
  return (
    <Suspense fallback={<Loading rows={5} className="mt-10" />}>
      <Resolve params={params} portal={portal} />
    </Suspense>
  );
}
