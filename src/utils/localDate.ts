/**
 * The calendar day (YYYY-MM-DD) of `date` in the shop's time zone. Without a
 * zone it is the device's own, which is the shop's on its own devices.
 *
 * Use it for any date a screen suggests by default: `toISOString()` gives the
 * UTC day, which is the previous day from midnight to 03:00 in Riyadh
 * (seen-live-audit-round3-2026-12-03-task.md M5).
 */
export function localDateISO(date: Date = new Date(), timeZone?: string): string {
  // en-CA formats a date as YYYY-MM-DD.
  return new Intl.DateTimeFormat('en-CA', { timeZone, year: 'numeric', month: '2-digit', day: '2-digit' }).format(date);
}
