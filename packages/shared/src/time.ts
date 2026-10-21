/*
  FlowPilot keeps business dates in Indian Standard Time (UTC+05:30, no
  daylight saving). A deadline "today" means today in India, also between
  midnight and 05:30 IST when the UTC date is still yesterday.
*/

export const IST_OFFSET_MS = 330 * 60_000;

/** The calendar date (YYYY-MM-DD) in India for an ISO timestamp. A plain date comes back unchanged. */
export const istDate = (iso: string) => (iso.length === 10 ? iso : new Date(Date.parse(iso) + IST_OFFSET_MS).toISOString().slice(0, 10));
