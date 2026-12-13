import { pushDelete, pushLead, type LeadRecord, type LeadSink } from './index';

/**
 * seen-leads-sheet-crm-task.md, phase 2: what is sent, and what is kept about it.
 *  * A request as it is now goes out; on success synced_at is set -- only if the
 *    row has not changed meanwhile (same updated_at), so a change made during the
 *    send is sent too. On failure sync_error says why; it stays unsent.
 *  * lead_sync_deletes: each id deleted from leads, removed from it once every
 *    destination has deleted its row.
 * Writing synced_at / sync_error alone does not move updated_at (the trigger in
 * 20270222000000_leads_sheet_sync.sql), so the retention clock is untouched.
 */
export const LEAD_COLUMNS = 'id, created_at, updated_at, source, name, phone, city, business_type, interest, status';

export type SyncRow = LeadRecord & { updated_at: string };
/** Told of each failure, with a reason that has no name or phone in it. */
export type Report = (error: string) => void;

export async function sendOne(db: any, row: SyncRow, sinks: LeadSink[], report: Report): Promise<boolean> {
  const r = await pushLead(row, sinks);
  const mark = r.ok ? { synced_at: new Date().toISOString(), sync_error: null } : { sync_error: r.error };
  const { error } = await db.from('leads').update(mark).eq('id', row.id).eq('updated_at', row.updated_at);
  if (!r.ok) report(r.error);
  else if (error) report(`mark: ${error.code ?? 'failed'}`);
  return r.ok;
}

/** The request just saved, by its id. */
export async function sendLeadById(db: any, id: string, sinks: LeadSink[], report: Report): Promise<boolean> {
  const { data, error } = await db.from('leads').select(LEAD_COLUMNS).eq('id', id).maybeSingle();
  if (error || !data) {
    report(`read: ${error?.code ?? 'missing'}`);
    return false;
  }
  return sendOne(db, data as SyncRow, sinks, report);
}

export interface SyncCounts { sent: number; failed: number; deleted: number; deleteFailed: number }

/**
 * Up to `leads` unsent requests (oldest first) and `deletes` deletions. `skip*`:
 * how many at the front already failed in this run, so they are not tried again.
 */
export async function catchUp(
  db: any, sinks: LeadSink[], report: Report,
  { leads = 10, deletes = 10, exceptId, skipLeads = 0, skipDeletes = 0 }: { leads?: number; deletes?: number; exceptId?: string; skipLeads?: number; skipDeletes?: number } = {},
): Promise<SyncCounts & { leadsSeen: number; deletesSeen: number }> {
  const counts = { sent: 0, failed: 0, deleted: 0, deleteFailed: 0, leadsSeen: 0, deletesSeen: 0 };
  if (!sinks.length) return counts;

  if (leads > 0) {
    let q = db.from('leads').select(LEAD_COLUMNS).is('synced_at', null);
    if (exceptId) q = q.neq('id', exceptId);
    const { data, error } = await q.order('created_at', { ascending: true }).order('id', { ascending: true }).range(skipLeads, skipLeads + leads - 1);
    if (error) report(`read: ${error.code ?? 'failed'}`);
    for (const row of (data ?? []) as SyncRow[]) {
      counts.leadsSeen++;
      if (await sendOne(db, row, sinks, report)) counts.sent++; else counts.failed++;
    }
  }

  if (deletes > 0) {
    const { data, error } = await db.from('lead_sync_deletes').select('lead_id, deleted_at')
      .order('deleted_at', { ascending: true }).range(skipDeletes, skipDeletes + deletes - 1);
    if (error) report(`read deletes: ${error.code ?? 'failed'}`);
    for (const d of (data ?? []) as Array<{ lead_id: string; deleted_at: string }>) {
      counts.deletesSeen++;
      const r = await pushDelete(d.lead_id, sinks);
      if (!r.ok) {
        counts.deleteFailed++;
        report(r.error);
        continue;
      }
      const { error: e } = await db.from('lead_sync_deletes').delete().eq('lead_id', d.lead_id).eq('deleted_at', d.deleted_at);
      if (e) report(`clear delete: ${e.code ?? 'failed'}`);
      counts.deleted++;
    }
  }
  return counts;
}

/** The daily run: everything unsent and every deletion, 50 at a time, within the time given. */
export async function syncAll(db: any, sinks: LeadSink[], report: Report, { batch = 50, budgetMs = 200_000, now = Date.now } = {}): Promise<SyncCounts & { done: boolean }> {
  const total = { sent: 0, failed: 0, deleted: 0, deleteFailed: 0 };
  const start = now();
  let leadsLeft = true;
  let deletesLeft = true;
  while ((leadsLeft || deletesLeft) && now() - start < budgetMs) {
    const c = await catchUp(db, sinks, report, {
      leads: leadsLeft ? batch : 0, deletes: deletesLeft ? batch : 0,
      skipLeads: total.failed, skipDeletes: total.deleteFailed,
    });
    total.sent += c.sent; total.failed += c.failed; total.deleted += c.deleted; total.deleteFailed += c.deleteFailed;
    leadsLeft = leadsLeft && c.leadsSeen === batch;
    deletesLeft = deletesLeft && c.deletesSeen === batch;
  }
  return { ...total, done: !leadsLeft && !deletesLeft };
}
