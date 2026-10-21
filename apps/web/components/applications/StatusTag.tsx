import { STATUS_LABEL, type ApplicationStatus } from "@flowpilot/shared";
import { LevelTag, Stamp } from "@/components/paper/marks";
import { ageingLevel } from "@/lib/format";

/** Closed cases get a rubber stamp; open ones get their ageing colour code. */
export function StatusMark({ status, daysInStage, slaDays }: { status: ApplicationStatus; daysInStage: number | null; slaDays: number | null }) {
  switch (status) {
    case "APPROVED":
      return <Stamp tone="ok" tilt={-3} className="!text-[9px] !tracking-[0.12em]">Approved</Stamp>;
    case "CONDITIONALLY_APPROVED":
      return <Stamp tone="ok" tilt={2} className="!text-[9px] !tracking-[0.12em]">Approved · conditions</Stamp>;
    case "REJECTED":
      return <Stamp tone="tape" tilt={-3} className="!text-[9px] !tracking-[0.12em]">Rejected</Stamp>;
    case "WITHDRAWN":
      return <Stamp tone="ink" tilt={2} className="!text-[9px] !tracking-[0.12em]">Withdrawn</Stamp>;
    case "RETURNED":
      return <LevelTag level="late">{STATUS_LABEL.RETURNED}</LevelTag>;
    default:
      return <LevelTag level={ageingLevel(daysInStage, slaDays)} />;
  }
}
