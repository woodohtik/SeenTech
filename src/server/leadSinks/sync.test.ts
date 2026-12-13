import { describe, expect, it } from 'vitest';
import type { LeadSink } from './index';
import { catchUp, sendOne, syncAll, type SyncRow } from './sync';

// seen-leads-sheet-crm-task.md, phases 2 and 5: what is kept about each send, with a fake database.
const lead = (n: number): SyncRow => ({
  id: `id-${n}`, created_at: `2026-12-0${n}T10:00:00Z`, updated_at: `2026-12-0${n}T10:00:00Z`, source: 'landing_demo',
  name: 'x', phone: '0550000000', city: null, business_type: 'mens', interest: null, status: 'new',
});

function fakeDb(unsent: SyncRow[], deletes: Array<{ lead_id: string; deleted_at: string }> = []) {
  const updates: Array<{ row: Record<string, unknown>; where: Record<string, string> }> = [];
  const cleared: string[] = [];
  const query = (rows: any[]) => {
    let list = [...rows];
    const q: any = {
      is: () => q, order: () => q,
      neq: (_c: string, v: string) => { list = list.filter((r) => r.id !== v); return q; },
      range: async (a: number, b: number) => ({ data: list.slice(a, b + 1), error: null }),
    };
    return q;
  };
  const db = {
    from: (table: string) => ({
      select: () => query(table === 'leads' ? unsent : deletes),
      update: (row: Record<string, unknown>) => {
        const where: Record<string, string> = {};
        const q: any = { eq: (c: string, v: string) => { where[c] = v; if (Object.keys(where).length === 2) { updates.push({ row, where }); if (row.synced_at) unsent.splice(unsent.findIndex((r) => r.id === where.id), 1); return Promise.resolve({ error: null }); } return q; } };
        return q;
      },
      delete: () => {
        const where: Record<string, string> = {};
        const q: any = { eq: (c: string, v: string) => { where[c] = v; if (Object.keys(where).length === 2) { cleared.push(where.lead_id); deletes.splice(deletes.findIndex((d) => d.lead_id === where.lead_id), 1); return Promise.resolve({ error: null }); } return q; } };
        return q;
      },
    }),
  };
  return { db, updates, cleared };
}

const sink = (fail: (id: string) => boolean = () => false): LeadSink & { calls: string[] } => {
  const calls: string[] = [];
  return {
    name: 'sheet', calls,
    upsert: async (l) => { calls.push(`upsert ${l.lead_id}`); if (fail(l.lead_id)) throw new Error('down'); },
    remove: async (id) => { calls.push(`delete ${id}`); if (fail(id)) throw new Error('down'); },
  };
};

describe('one send', () => {
  it('success: synced_at, only on the row as it was sent (its updated_at)', async () => {
    const { db, updates } = fakeDb([lead(1)]);
    const reports: string[] = [];
    expect(await sendOne(db, lead(1), [sink()], (e) => reports.push(e))).toBe(true);
    expect(updates).toHaveLength(1);
    expect(updates[0].where).toEqual({ id: 'id-1', updated_at: lead(1).updated_at });
    expect(updates[0].row).toMatchObject({ sync_error: null });
    expect(typeof updates[0].row.synced_at).toBe('string');
    expect(reports).toEqual([]);
  });

  it('failure: the reason on the row, still unsent, and reported', async () => {
    const { db, updates } = fakeDb([lead(1)]);
    const reports: string[] = [];
    expect(await sendOne(db, lead(1), [sink(() => true)], (e) => reports.push(e))).toBe(false);
    expect(updates[0].row).toEqual({ sync_error: 'sheet: down' });
    expect(reports).toEqual(['sheet: down']);
  });
});

describe('catching up', () => {
  it('up to 10 unsent and 10 deletions; the request just sent is not sent twice', async () => {
    const rows = Array.from({ length: 12 }, (_, i) => lead((i % 9) + 1)).map((r, i) => ({ ...r, id: `id-${i}` }));
    const dels = [{ lead_id: 'gone-1', deleted_at: '2026-12-01' }];
    const { db, cleared } = fakeDb(rows, dels);
    const s = sink();
    const c = await catchUp(db, [s], () => {}, { exceptId: 'id-0' });
    expect(c.sent).toBe(10);
    expect(s.calls).not.toContain('upsert id-0');
    expect(s.calls).toContain('delete gone-1');
    expect(cleared).toEqual(['gone-1']);
  });

  it('a deletion the sheet did not take stays in the log', async () => {
    const dels = [{ lead_id: 'gone-1', deleted_at: '2026-12-01' }];
    const { db, cleared } = fakeDb([], dels);
    const c = await catchUp(db, [sink(() => true)], () => {});
    expect(c.deleteFailed).toBe(1);
    expect(cleared).toEqual([]);
  });

  it('no destination: nothing read, nothing sent', async () => {
    const { db, updates } = fakeDb([lead(1)], [{ lead_id: 'g', deleted_at: 'd' }]);
    expect(await catchUp(db, [], () => {})).toMatchObject({ sent: 0, deleted: 0, leadsSeen: 0 });
    expect(updates).toEqual([]);
  });
});

describe('the daily run', () => {
  it('everything, 50 at a time; a row that keeps failing is tried once, not forever', async () => {
    const rows = Array.from({ length: 120 }, (_, i) => ({ ...lead(1), id: `id-${i}` }));
    const { db } = fakeDb(rows);
    const s = sink((id) => id === 'id-3');
    const c = await syncAll(db, [s], () => {}, { batch: 50 });
    expect(c).toMatchObject({ sent: 119, failed: 1, done: true });
    expect(s.calls.filter((x) => x === 'upsert id-3')).toHaveLength(1);
  });

  it('stops at its time budget', async () => {
    let t = 0;
    const rows = Array.from({ length: 120 }, (_, i) => ({ ...lead(1), id: `id-${i}` }));
    const { db } = fakeDb(rows);
    const c = await syncAll(db, [sink()], () => {}, { batch: 50, budgetMs: 2, now: () => (t += 1) - 1 });
    expect(c.sent).toBe(50);
    expect(c.done).toBe(false);
  });
});
