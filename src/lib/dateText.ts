import { localeOf } from './direction';

/**
 * A date and a time as text that reads the same wherever it is put
 * (seen-full-live-audit-2026-12-02-task.md, T5).
 *
 * `toLocaleString('ar-…')` puts hidden direction marks between the numbers
 * («2‏/12‏/2026»); inside a left-to-right element they scrambled the date
 * («‎/2026/12، 1:29 ص2») and turned «01:29 ص» around. Here: the date is
 * day/month/year, as in DateTimeDisplay; the time is the language's own
 * (ص/م) without the marks; each is wrapped in an isolate, so the text around
 * it -- Arabic or not, a sentence or a table cell -- cannot reorder it.
 *
 * For a screen. Not for a file or a number someone copies into another
 * program (the isolates are characters): use dayMonthYear there.
 */
export type DateInput = string | number | Date | null | undefined;

const MARKS = /[‎‏؜]/g;
const LRI = '⁦'; // left-to-right isolate
const FSI = '⁨'; // first-strong isolate: takes its direction from its own text
const PDI = '⁩';

function toDate(value: DateInput): Date | null {
  if (value === null || value === undefined || value === '') return null;
  const d = value instanceof Date ? value : new Date(value);
  return isNaN(d.getTime()) ? null : d;
}

/** 02/12/2026 -- plain, for files and for DateTimeDisplay. */
export function dayMonthYear(d: Date): string {
  return `${String(d.getDate()).padStart(2, '0')}/${String(d.getMonth() + 1).padStart(2, '0')}/${d.getFullYear()}`;
}

/** The clock in the language's own words (01:29 ص), without direction marks. */
export function clockText(d: Date, lang?: string | null): string {
  return d.toLocaleTimeString(localeOf(lang), { hour: '2-digit', minute: '2-digit', hour12: true }).replace(MARKS, '');
}

export function dateText(value: DateInput): string {
  const d = toDate(value);
  return d ? `${LRI}${dayMonthYear(d)}${PDI}` : '-';
}

export function timeText(value: DateInput, lang?: string | null): string {
  const d = toDate(value);
  return d ? `${FSI}${clockText(d, lang)}${PDI}` : '-';
}

export function dateTimeText(value: DateInput, lang?: string | null): string {
  const d = toDate(value);
  return d ? `${dateText(d)} ${timeText(d, lang)}` : '-';
}
