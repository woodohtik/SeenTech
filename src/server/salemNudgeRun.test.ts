import { beforeEach, describe, expect, it, vi } from 'vitest';

// seen-salem-employee-task.md, phase 4, acceptance: the first open of the day sends the welcome at once and a
// refresh or a second tab does not repeat it; two hours later with nothing new, nothing; no amount without
// reports.financial; at most 4 rounds a day, while a reminder still comes; switched off, nothing at all.
const settings = { is_enabled: true, nudges_enabled: true, active_provider: 'gemini' };
let perms: Record<string, boolean> = {};
vi.mock('./assistantTurn.ts', () => ({ loadAssistantSettings: async () => settings }));
vi.mock('./assistantOptIn.ts', () => ({ readOptIn: async () => true }));
vi.mock('./assistantBranch.ts', () => ({ assistantBranchScope: async () => null }));
vi.mock('./assistantToolGuard.ts', () => ({ hasOperationalPermission: async (_c: unknown, k: string) => perms[k] === true }));

import { runNudges, ROUND_GAP_MS } from './salemNudgeRun';

type Row = Record<string, any>;
function fakeDb(state: Record<string, Row[]>, rpc: Record<string, unknown>) {
  const calls: string[] = [];
  const from = (table: string) => {
    const filters: ((r: Row) => boolean)[] = [];
    let mode: 'select' | 'update' | 'upsert' = 'select';
    let patch: Row = {};
    const upserted: Row[] = [];
    const rows = () => (state[table] ??= []).filter((r) => filters.every((f) => f(r)));
    const run = () => {
      if (mode === 'update') { const hit = rows(); hit.forEach((r) => Object.assign(r, patch)); return hit; }
      if (mode === 'upsert') return upserted;
      return rows();
    };
    const q: any = {
      select: () => q,
      eq: (k: string, v: unknown) => (filters.push((r) => r[k] === v), q),
      match: (m: Row) => (Object.entries(m).forEach(([k, v]) => filters.push((r) => r[k] === v)), q),
      is: (k: string, v: unknown) => (filters.push((r) => (r[k] ?? null) === v), q),
      lte: (k: string, v: string) => (filters.push((r) => r[k] <= v), q),
      gte: (k: string, v: string) => (filters.push((r) => Date.parse(r[k]) >= Date.parse(v)), q),
      update: (p: Row) => ((mode = 'update'), (patch = p), q),
      upsert: (list: Row | Row[], opts: { onConflict: string; ignoreDuplicates?: boolean }) => {
        mode = 'upsert';
        const keys = opts.onConflict.split(',');
        const all = (state[table] ??= []);
        for (const r of Array.isArray(list) ? list : [list]) {
          const old = all.find((o) => keys.every((k) => o[k] === r[k]));
          if (old) { if (!opts.ignoreDuplicates) Object.assign(old, r); continue; }
          const row = { id: `${table}-${all.length + 1}`, created_at: now.toISOString(), ...r };
          all.push(row);
          upserted.push(row);
        }
        calls.push(`upsert:${table}`);
        return q;
      },
      maybeSingle: async () => ({ data: run()[0] ?? null, error: null }),
      then: (ok: (v: unknown) => unknown) => Promise.resolve({ data: run(), error: null }).then(ok),
    };
    return q;
  };
  return { calls, db: { from, rpc: async (name: string) => (calls.push(`rpc:${name}`), { data: rpc[name] ?? null, error: null }) } };
}

let now = new Date('2026-12-29T05:30:00Z'); // 08:30 in Riyadh
const who = { tenantId: 't1', uid: 'u1', role: 'manager', staffId: 's1' };
const facts = (over: Row = {}) => ({
  today: '2026-12-29', hasOrders: true,
  dueToday: { count: 0, orders: [] }, overdue: { count: 0, orders: [] }, readyWaiting: { count: 0, orders: [] }, stuck: { count: 0, orders: [] },
  openShiftSinceYesterday: false, zatcaUnsent: { count: 0, first: null }, deliveredYesterday: 2, lastWorkDay: '2026-12-28', ...over,
});
let state: Record<string, Row[]>;
let rpc: Record<string, unknown>;

beforeEach(() => {
  now = new Date('2026-12-29T05:30:00Z');
  settings.nudges_enabled = true;
  perms = { 'orders.view': true, 'reports.financial': true };
  state = { tenants: [{ id: 't1', assistant_enabled: true, vertical: 'mens_tailoring' }], staff: [{ id: 's1', name: 'فهد العتيبي' }] };
  rpc = {
    salem_shop_facts: facts({ dueToday: { count: 1, orders: [{ n: 1045, status: 'sewing' }] } }),
    assistant_get_sales_summary: { totalSales: 2340, invoiceCount: 7 },
  };
});

describe('runNudges', () => {
  it('the first open of the day: the welcome at once; a refresh or a second tab gets nothing', async () => {
    const { db } = fakeDb(state, rpc);
    const first = await runNudges(db, who, now);
    expect(first.length).toBeGreaterThanOrEqual(3);
    expect(first[0].body).toContain('فهد');
    expect(first[0].body).not.toContain('العتيبي');
    expect(first.map((n) => n.body).join(' ')).toContain('2,340');
    expect(await runNudges(db, who, now)).toEqual([]);
  });

  it('two hours later with nothing new: nothing; something new: it, and the round is counted', async () => {
    const { db } = fakeDb(state, rpc);
    await runNudges(db, who, now);
    now = new Date(now.getTime() + ROUND_GAP_MS + 60_000);
    expect(await runNudges(db, who, now)).toEqual([]);
    rpc.salem_shop_facts = facts({
      dueToday: { count: 1, orders: [{ n: 1045, status: 'sewing' }] },
      overdue: { count: 1, orders: [{ n: 1038, days: 1 }] },
    });
    const round = await runNudges(db, who, now);
    expect(round).toHaveLength(1);
    expect(round[0].body).toContain('1038');
    expect(state.salem_nudge_prefs[0]).toMatchObject({ round_day: '2026-12-29', rounds: 1 });
  });

  it('less than two hours after the last: no round, even with something new', async () => {
    const { db } = fakeDb(state, rpc);
    await runNudges(db, who, now);
    rpc.salem_shop_facts = facts({ overdue: { count: 1, orders: [{ n: 1038, days: 1 }] } });
    expect(await runNudges(db, who, new Date(now.getTime() + 30 * 60_000))).toEqual([]);
  });

  it('without reports.financial: no amount is read or said', async () => {
    perms = { 'orders.view': true };
    const { db, calls } = fakeDb(state, rpc);
    const sent = await runNudges(db, who, now);
    expect(calls).not.toContain('rpc:assistant_get_sales_summary');
    expect(sent.map((n) => n.body).join(' ')).not.toMatch(/ريال|2,340/);
  });

  it('4 rounds today: no more rounds, but a reminder whose time came still comes', async () => {
    const { db } = fakeDb(state, rpc);
    await runNudges(db, who, now);
    state.salem_nudge_prefs = [{ tenant_id: 't1', staff_id: 's1', enabled: true, round_day: '2026-12-29', rounds: 4 }];
    state.salem_reminders = [{ id: 'r1', tenant_id: 't1', staff_id: 's1', body: 'تكلم أبو فهد', due_at: '2026-12-29T08:00:00.000Z', delivered_at: null, cancelled_at: null }];
    now = new Date('2026-12-29T09:00:00Z');
    rpc.salem_shop_facts = facts({ overdue: { count: 1, orders: [{ n: 1038, days: 1 }] } });
    const sent = await runNudges(db, who, now);
    expect(sent).toHaveLength(1);
    expect(sent[0].kind).toBe('reminder');
    expect(sent[0].body).toContain('تكلم أبو فهد');
    expect(state.salem_reminders[0].delivered_at).toBeTruthy();
    expect(await runNudges(db, who, now)).toEqual([]);
  });

  it('switched off by the platform or by the employee: nothing, and nothing read', async () => {
    settings.nudges_enabled = false;
    const a = fakeDb(state, rpc);
    expect(await runNudges(a.db, who, now)).toEqual([]);
    expect(a.calls).toEqual([]);
    settings.nudges_enabled = true;
    state.salem_nudge_prefs = [{ tenant_id: 't1', staff_id: 's1', enabled: false }];
    const b = fakeDb(state, rpc);
    expect(await runNudges(b.db, who, now)).toEqual([]);
    expect(b.calls).toEqual([]);
  });

  it('no employee behind the session: nothing', async () => {
    const { db } = fakeDb(state, rpc);
    expect(await runNudges(db, { ...who, staffId: null }, now)).toEqual([]);
  });
});
