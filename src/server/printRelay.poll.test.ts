import { afterEach, describe, expect, it, vi } from 'vitest';

// seen-vercel-usage-print-agent-task.md, acceptance 1: one idle print agent
// on the old long-poll path (/api/print/agent/poll), for five minutes -- how many
// database queries does it cost? The agent asks again as soon as it gets 204
// (its old loop). Every supabaseAdmin.from() is one query.
let queries = 0;
let lastSeen = new Date().toISOString();
const chain = (table: string) => {
  const q: any = {};
  for (const m of ['select', 'eq', 'lt', 'in', 'order', 'limit', 'delete']) q[m] = () => q;
  q.update = (patch: any) => { if (table === 'print_stations' && patch.last_seen_at) q._touch = patch.last_seen_at; return q; };
  q.maybeSingle = async () => {
    if (table === 'print_stations') return { data: { id: 's1', agent_token: 'tok', last_seen_at: lastSeen } };
    return { data: null };
  };
  q.then = (ok: any) => { if (q._touch && (q._lt === undefined || lastSeen < q._lt)) lastSeen = q._touch; return Promise.resolve({ data: null }).then(ok); };
  q.lt = (col: string, v: string) => { if (col === 'last_seen_at') q._lt = v; return q; };
  return q;
};
vi.mock('./supabase-admin.ts', () => ({ supabaseAdmin: { from: (t: string) => { queries += 1; return chain(t); } } }));
vi.mock('./middleware/authMiddleware.ts', () => ({ authenticate: (_r: any, _s: any, n: any) => n() }));
vi.mock('./logger.ts', () => ({ logger: { info: () => {}, warn: () => {}, error: () => {} } }));

afterEach(() => { vi.useRealTimers(); });

async function idleMinutes(minutes: number): Promise<number> {
  vi.useFakeTimers();
  const { registerPrintRelay } = await import('./printRelay');
  const routes: Record<string, any> = {};
  const app: any = { get: (p: string, ...h: any[]) => { routes[`GET ${p}`] = h[h.length - 1]; }, post: (p: string, ...h: any[]) => { routes[`POST ${p}`] = h[h.length - 1]; }, use: () => {}, delete: () => {}, put: () => {} };
  registerPrintRelay(app);
  const poll = routes['GET /api/print/agent/poll'];
  queries = 0;
  const end = Date.now() + minutes * 60_000;
  while (Date.now() < end) {
    let done = false;
    const res: any = { writableEnded: false, status: () => res, end: () => { res.writableEnded = true; done = true; }, json: () => { res.writableEnded = true; done = true; } };
    const req: any = { query: { stationId: 's1' }, headers: { authorization: 'Bearer tok' }, on: () => {} };
    void poll(req, res);
    while (!done) await vi.advanceTimersByTimeAsync(250);
  }
  return queries / minutes;
}

describe('the old long-poll path, one idle agent', () => {
  it('costs about 20 database queries a minute (it was about 68)', async () => {
    // Five minutes, as the task measures it, per minute.
    const n = await idleMinutes(5);
    console.log(`[print-relay] idle agent: ${n.toFixed(1)} queries a minute`);
    expect(n).toBeLessThanOrEqual(22);
  });
});
