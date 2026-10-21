/* Date helpers. Business "now" always comes from ClockService; these only convert and count.
   Calendar dates are Indian dates (istDate in packages/shared). */

import { istDate } from "@flowpilot/shared";

export const DAY_MS = 86_400_000;

export const iso = (d: Date) => d.toISOString();
export const isoOrNull = (d: Date | null | undefined) => (d ? d.toISOString() : null);

/** A DATE column comes back as UTC midnight; keep just YYYY-MM-DD. */
export const dateOnly = (d: Date) => d.toISOString().slice(0, 10);
export const dateOnlyOrNull = (d: Date | null | undefined) => (d ? dateOnly(d) : null);

/** YYYY-MM-DD → Date at UTC midnight, for writing DATE columns. */
export const asDate = (isoDate: string) => new Date(`${isoDate.slice(0, 10)}T00:00:00.000Z`);

export function addDays(isoTime: string, days: number) {
  return new Date(Date.parse(isoTime) + days * DAY_MS).toISOString();
}

export function addDaysDate(isoDate: string, days: number) {
  return addDays(`${isoDate.slice(0, 10)}T00:00:00.000Z`, days).slice(0, 10);
}

/** Whole calendar days from a to b, counted on Indian dates. */
export function daysBetween(a: string, b: string) {
  return Math.round((Date.parse(istDate(b)) - Date.parse(istDate(a))) / DAY_MS);
}

export function fmtDate(isoTime: string) {
  const plainDate = isoTime.length === 10;
  return new Date(plainDate ? `${isoTime}T00:00:00Z` : isoTime).toLocaleDateString("en-IN", {
    day: "numeric",
    month: "short",
    year: "numeric",
    timeZone: plainDate ? "UTC" : "Asia/Kolkata",
  });
}
