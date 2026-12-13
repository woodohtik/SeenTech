import { describe, expect, it, vi } from 'vitest';
import { enabledSinks, pushDelete, pushLead, SINK_TIMEOUT_MS, sinkError, toSheetLead, type LeadRecord } from './index';
import { googleSheetSink } from './googleSheet';

// seen-leads-sheet-crm-task.md, phases 2 and 5: the Google Sheet destination, with a fake fetch.
const row: LeadRecord = {
  id: 'a9100000-0000-4000-8000-0000000000a1', created_at: '2026-12-10T21:30:00.000Z', source: 'waitlist_womens',
  name: 'مشغل ريم', phone: '0551234567', city: 'جدة', business_type: 'womens', interest: 'abayas', status: 'waitlist',
};
const answer = (body: unknown, status = 200) => Promise.resolve(new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } }));

function sheet(reply: (body: any) => Promise<Response> = () => answer({ ok: true })) {
  const sent: any[] = [];
  const fetchImpl = vi.fn(async (_url: string, init: RequestInit) => {
    const body = JSON.parse(String(init.body));
    sent.push(body);
    return reply(body);
  }) as unknown as typeof fetch;
  return { sent, fetchImpl, sinks: [googleSheetSink('https://script.google.test/exec', 's3cret', fetchImpl)] };
}

describe('what reaches the sheet (Q3)', () => {
  it('the fields in Q3 and nothing else, in the team\'s words, the time in Riyadh', () => {
    expect(toSheetLead(row)).toEqual({
      lead_id: row.id, date: '2026-12-11 00:30', source: 'قائمة انتظار النسائي', name: 'مشغل ريم', phone: '0551234567',
      city: 'جدة', activity: 'خياطة نسائية', interest: 'عبايات', status: 'في الانتظار',
    });
    const demo = toSheetLead({ ...row, source: 'landing_demo', city: null, interest: null, business_type: 'mens', status: 'new' });
    expect(demo).toMatchObject({ source: 'احجز عرضاً', city: '', interest: '', activity: 'خياطة رجالية', status: 'جديد' });
    expect(toSheetLead({ ...row, source: 'waitlist_curtains' }).source).toBe('قائمة انتظار الستائر');
  });

  it('no IP, no privacy version, whatever the row holds', () => {
    const extra = { ...row, privacy_version: '2026-12-07', ip: '1.2.3.4' } as LeadRecord;
    expect(Object.keys(toSheetLead(extra)).sort()).toEqual(['activity', 'city', 'date', 'interest', 'lead_id', 'name', 'phone', 'source', 'status']);
  });
});

describe('the Google Sheet', () => {
  it('upsert: the secret in the body, the action, the lead', async () => {
    const s = sheet();
    expect(await pushLead(row, s.sinks)).toEqual({ ok: true });
    expect(s.sent).toEqual([{ secret: 's3cret', action: 'upsert', lead: toSheetLead(row) }]);
  });

  it('delete: the id only', async () => {
    const s = sheet();
    expect(await pushDelete(row.id, s.sinks)).toEqual({ ok: true });
    expect(s.sent).toEqual([{ secret: 's3cret', action: 'delete', lead: { lead_id: row.id } }]);
  });

  it('a wrong secret: the script refuses, and the send is a failure', async () => {
    const s = sheet((body) => answer(body.secret === 'right' ? { ok: true } : { ok: false, error: 'bad secret' }));
    expect(await pushLead(row, s.sinks)).toEqual({ ok: false, error: 'sheet: bad secret' });
  });

  it('an HTTP error or an answer that is not JSON is a failure', async () => {
    expect(await pushLead(row, sheet(() => answer({}, 500)).sinks)).toEqual({ ok: false, error: 'sheet: http 500' });
    expect(await pushLead(row, sheet(() => Promise.resolve(new Response('<html>'))).sinks)).toEqual({ ok: false, error: 'sheet: not json' });
  });

  it('waits 3 seconds at most: a sheet that does not answer does not hold the reply', async () => {
    expect(SINK_TIMEOUT_MS).toBe(3000);
    const s = sheet(() => new Promise<Response>(() => { /* never */ }));
    const t0 = Date.now();
    expect(await pushLead(row, s.sinks, 50)).toEqual({ ok: false, error: 'sheet: timeout' });
    expect(Date.now() - t0).toBeLessThan(1000);
  });

  it('a reason never carries a phone', () => {
    expect(sinkError('sheet', new Error('duplicate 0551234567'))).not.toContain('0551234567');
  });
});

describe('the keys', () => {
  it('without both keys there is no destination, and nothing is sent', async () => {
    const fetchImpl = vi.fn() as unknown as typeof fetch;
    expect(enabledSinks({}, fetchImpl)).toEqual([]);
    expect(enabledSinks({ LEADS_SHEET_URL: 'https://x.test' }, fetchImpl)).toEqual([]);
    expect(enabledSinks({ LEADS_SHEET_SECRET: 'k' }, fetchImpl)).toEqual([]);
    expect(await pushLead(row, enabledSinks({}, fetchImpl))).toEqual({ ok: true });
    expect(fetchImpl).not.toHaveBeenCalled();
  });

  it('with both, the sheet', () => {
    expect(enabledSinks({ LEADS_SHEET_URL: 'https://x.test', LEADS_SHEET_SECRET: 'k' }).map((s) => s.name)).toEqual(['sheet']);
  });
});
