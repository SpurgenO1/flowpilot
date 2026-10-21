"use client";

import { EvcBoard } from "@/components/evc/EvcBoard";
import { PageHeader } from "@/components/paper/marks";
import { useMe } from "@/lib/auth";

export default function EvcPage() {
  const me = useMe();
  const member = me.user.role === "EVC_MEMBER";
  return (
    <div>
      <PageHeader
        kicker="Module C · Expert Visit Committee"
        title={member ? "Your visits" : "EVC scheduling"}
        lede={
          member
            ? "Visits you are on. Once a visit has happened, file the report here; the regional office can then move the case on."
            : "Cases join this queue on their own once preliminary processing clears. Schedule before the deadline or it escalates, like everything else."
        }
      />
      <EvcBoard />
    </div>
  );
}
