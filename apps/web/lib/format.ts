import { DAY_MS, IST_OFFSET_MS, istDate } from "@flowpilot/shared";

/*
  Date helpers. "Today" always comes from the API's clock (GET /auth/me → now),
  never from the browser, so the simulated clock moves the whole UI. Times are
  shown in Indian Standard Time wherever the browser is.
*/

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const WEEKDAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

// plain dates stay as they are; timestamps are shifted to IST and read with the UTC getters below
const d = (iso: string) => new Date(iso.length === 10 ? `${iso}T00:00:00Z` : Date.parse(iso) + IST_OFFSET_MS);

export function fmtDate(iso: string | null | undefined) {
  if (!iso) return "—";
  const x = d(iso);
  return `${x.getUTCDate()} ${MONTHS[x.getUTCMonth()]} ${x.getUTCFullYear()}`;
}

export function fmtShort(iso: string | null | undefined) {
  if (!iso) return "—";
  const x = d(iso);
  return `${x.getUTCDate()} ${MONTHS[x.getUTCMonth()]}`;
}

export function fmtTime(iso: string) {
  const x = d(iso);
  return `${String(x.getUTCHours()).padStart(2, "0")}:${String(x.getUTCMinutes()).padStart(2, "0")}`;
}

export const fmtWeekday = (iso: string) => WEEKDAYS[d(iso).getUTCDay()];

/** Whole calendar days from a to b, on Indian dates. */
export function daysBetween(a: string, b: string) {
  return Math.round((Date.parse(istDate(b)) - Date.parse(istDate(a))) / DAY_MS);
}

export function addDays(iso: string, days: number) {
  return new Date(d(iso).getTime() + days * DAY_MS).toISOString().slice(0, 10);
}

/** "today", "in 4 days", "12 days ago" relative to the server clock. */
export function relDays(iso: string | null | undefined, now: string) {
  if (!iso) return "";
  const n = daysBetween(now, iso);
  if (n === 0) return "today";
  if (n === 1) return "tomorrow";
  if (n === -1) return "yesterday";
  return n > 0 ? `in ${n} days` : `${-n} days ago`;
}

export function fmtNum(n: number) {
  return n.toLocaleString("en-IN");
}

export type Level = "ok" | "watch" | "late" | "crit";

export const LEVEL_LABEL: Record<Level, string> = {
  ok: "On track",
  watch: "Nearing SLA",
  late: "Past SLA",
  crit: "Past 2× SLA",
};

/** Ageing colour code from days spent against the stage SLA. */
export function ageingLevel(days: number | null, sla: number | null): Level {
  if (days === null || !sla) return "ok";
  const r = days / sla;
  if (r > 2) return "crit";
  if (r > 1) return "late";
  if (r >= 0.75) return "watch";
  return "ok";
}

export function initials(name: string) {
  return name
    .replace(/^(Dr|Prof|Er|Smt|Shri|Mr|Ms|Mrs)\.?\s+/i, "")
    .split(/[\s.]+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0])
    .join("")
    .toUpperCase();
}
