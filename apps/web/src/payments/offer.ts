import { ACCESS_MONTHS, JAKARTA_OFFSET_HOURS } from "@suraluna/contract";

// The one offer. The Worker decides the real end date when a payment is
// confirmed; this is what the form says before that.

/** Today in Jakarta as YYYY-MM-DD, the day an invitation's rules count in. */
export function jakartaToday(now = Date.now()): string {
  return new Date(now + JAKARTA_OFFSET_HOURS * 3_600_000)
    .toISOString()
    .slice(0, 10);
}

/** The offer's calendar months later, on the last day of a shorter month. */
export function offerEnd(start: string): string {
  const [year, month, day] = start.split("-").map(Number);
  const lastDay = new Date(
    Date.UTC(year, month + ACCESS_MONTHS, 0),
  ).getUTCDate();
  return new Date(
    Date.UTC(year, month - 1 + ACCESS_MONTHS, Math.min(day, lastDay)),
  )
    .toISOString()
    .slice(0, 10);
}

/** The first of these days that falls after the page would close. */
export function dayAfterClosing(days: string[], end: string): string | null {
  return days.filter((day) => day > end).sort()[0] ?? null;
}
