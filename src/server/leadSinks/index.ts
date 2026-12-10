import ar from '../../i18n/locales/ar.json';
import { scrubText } from '../../lib/sentryScrub';
import { googleSheetSink } from './googleSheet';

/**
 * seen-leads-sheet-crm-task.md, phase 2: where a visitor's request is copied
 * for the team to work from. public.leads stays the record; a destination is
 * a copy, and a failed send loses nothing (synced_at stays empty and it is
 * sent again -- leadSync.ts).
 *
 * A destination is one file in this folder with this shape, added to
 * enabledSinks() when its keys are set. Today: the Google Sheet (Q1).
 */
export interface SheetLead {
  lead_id: string;
  /** The day and time in Riyadh, as the team reads it. */
  date: string;
  source: string;
  name: string;
  phone: string;
  city: string;
  activity: string;
  interest: string;
  status: string;
}

export interface LeadSink {
  name: string;
  upsert(lead: SheetLead, signal: AbortSignal): Promise<void>;
  remove(leadId: string, signal: AbortSignal): Promise<void>;
}

export const SINK_TIMEOUT_MS = 3000;

/** The destinations whose keys are set. */
export function enabledSinks(env: Record<string, string | undefined> = process.env, fetchImpl: typeof fetch = fetch): LeadSink[] {
  const sinks: LeadSink[] = [];
  const url = (env.LEADS_SHEET_URL || '').trim();
  const secret = (env.LEADS_SHEET_SECRET || '').trim();
  if (url && secret) sinks.push(googleSheetSink(url, secret, fetchImpl));
  return sinks;
}

/** The row of public.leads a destination is built from. */
export interface LeadRecord {
  id: string; created_at: string; source: string | null; name: string; phone: string;
  city: string | null; business_type: string | null; interest: string | null; status: string | null;
}

/** Q3: the source in the team's words. */
const SOURCE: Record<string, string> = {
  landing_demo: 'احجز عرضاً',
  waitlist_womens: 'قائمة انتظار النسائي',
  waitlist_curtains: 'قائمة انتظار الستائر',
};
/** A waiting-list request's status, which the inbox's list of statuses does not name. */
const STATUS_EXTRA: Record<string, string> = { waitlist: 'في الانتظار' };
const labels = ar.leads_inbox as { status: Record<string, string>; interest: Record<string, string>; activity: Record<string, string> };

/** Riyadh is UTC+3 all year. */
export function riyadhTime(iso: string): string {
  const d = new Date(new Date(iso).getTime() + 3 * 60 * 60 * 1000);
  return d.toISOString().slice(0, 16).replace('T', ' ');
}

/** Q3: these fields and nothing else (no address, no privacy version). */
export function toSheetLead(r: LeadRecord): SheetLead {
  return {
    lead_id: r.id,
    date: riyadhTime(r.created_at),
    source: SOURCE[r.source ?? ''] ?? r.source ?? '',
    name: r.name,
    phone: r.phone,
    city: r.city ?? '',
    activity: r.business_type ? labels.activity[r.business_type] ?? r.business_type : '',
    interest: r.interest ? labels.interest[r.interest] ?? r.interest : '',
    status: r.status ? labels.status[r.status] ?? STATUS_EXTRA[r.status] ?? r.status : '',
  };
}

export type SinkResult = { ok: true } | { ok: false; error: string };

/** A reason fit for leads.sync_error and Sentry: short, and no phone or email in it. */
export function sinkError(sink: string, err: unknown): string {
  const raw = err instanceof Error ? (err.name === 'AbortError' || err.name === 'TimeoutError' ? 'timeout' : err.message) : String(err);
  return scrubText(`${sink}: ${raw}`).slice(0, 200);
}

async function eachSink(sinks: LeadSink[], timeoutMs: number, send: (s: LeadSink, signal: AbortSignal) => Promise<void>): Promise<SinkResult> {
  const errors: string[] = [];
  await Promise.all(sinks.map(async (sink) => {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    try {
      await Promise.race([
        send(sink, controller.signal),
        new Promise<never>((_, reject) => controller.signal.addEventListener('abort', () => reject(Object.assign(new Error('timeout'), { name: 'TimeoutError' })))),
      ]);
    } catch (err) {
      errors.push(sinkError(sink.name, err));
    } finally {
      clearTimeout(timer);
    }
  }));
  return errors.length ? { ok: false, error: errors.join('; ') } : { ok: true };
}

/** Sends the request to every destination, waiting at most timeoutMs for each. */
export function pushLead(row: LeadRecord, sinks: LeadSink[], timeoutMs = SINK_TIMEOUT_MS): Promise<SinkResult> {
  const lead = toSheetLead(row);
  return eachSink(sinks, timeoutMs, (s, signal) => s.upsert(lead, signal));
}

/** Deletes the request's row from every destination. */
export function pushDelete(leadId: string, sinks: LeadSink[], timeoutMs = SINK_TIMEOUT_MS): Promise<SinkResult> {
  return eachSink(sinks, timeoutMs, (s, signal) => s.remove(leadId, signal));
}
