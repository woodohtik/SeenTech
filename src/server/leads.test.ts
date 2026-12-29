import { describe, expect, it } from 'vitest';
import { parseLead, saveLead } from './leads';

// seen-seo-home-landing-pages-task.md, phase 4, and seen-trust-compliance-task.md
// phase 5: «سجل اهتمامك» and «احجز عرضاً» through POST /api/leads.
describe('parseLead', () => {
  it('a waitlist sign-up: name, Saudi mobile, city, kind of work', () => {
    expect(parseLead({ kind: 'waitlist_womens', name: ' مشغل ريم ', phone: '+966 55 123 4567', city: 'جدة', interest: 'abayas' })).toEqual({
      ok: true, lead: { source: 'waitlist_womens', status: 'waitlist', name: 'مشغل ريم', phone: '0551234567', city: 'جدة', interest: 'abayas', business_type: 'womens' },
    });
  });

  it('a demo request from the landing page takes its activity as written there', () => {
    const r = parseLead({ kind: 'landing_demo', name: 'محل', phone: '0551234567', activity: 'خياطة نسائية' });
    expect(r).toMatchObject({ ok: true, lead: { source: 'landing_demo', status: 'new', business_type: 'womens', city: null, interest: null } });
    expect(parseLead({ kind: 'landing_demo', name: 'Shop', phone: '0551234567', activity: "Men's Tailoring" })).toMatchObject({ ok: true, lead: { business_type: 'mens' } });
  });

  it.each([
    ['a short name', { name: 'م' }],
    ['a landline', { phone: '0112345678' }],
    ['no city', { city: '' }],
    ['a kind of work not on the list', { interest: 'cars' }],
    ["another page's kind of work", { interest: 'furnishings' }],
    ['an unknown form', { kind: 'newsletter' }],
  ])('refuses %s', (_label, change) => {
    const r = parseLead({ kind: 'waitlist_womens', name: 'مشغل ريم', phone: '0551234567', city: 'جدة', interest: 'abayas', ...change });
    expect(r.ok).toBe(false);
  });

  // seen-clothing-direction-task.md, phase 2: curtains and upholstery are no longer offered -- no new request for them.
  // The ones already in (business_type 'curtains', source waitlist_curtains) keep their names in the inbox and the sheet.
  it('no new curtains request: neither the waiting list nor «كنب وستائر» on the landing form', () => {
    expect(parseLead({ kind: 'waitlist_curtains', name: 'محل الستائر', phone: '0551234567', city: 'الرياض', interest: 'curtains' }).ok).toBe(false);
    expect(parseLead({ kind: 'landing_demo', name: 'محل', phone: '0551234567', activity: 'كنب وستائر' }).ok).toBe(false);
    expect(parseLead({ kind: 'landing_demo', name: 'Shop', phone: '0551234567', activity: 'Sofa & Curtains' }).ok).toBe(false);
  });

  it('a filled hidden field is a bot: no row, but no hint either', () => {
    expect(parseLead({ kind: 'waitlist_womens', name: 'مشغل ريم', phone: '0551234567', city: 'جدة', interest: 'abayas', website: 'http://spam' })).toEqual({ ok: true, bot: true });
  });
});

function fakeDb(existing: Array<{ id: string }> = []) {
  const calls: Array<{ op: string; row?: unknown; id?: string }> = [];
  const db = {
    from: () => ({
      select: () => {
        const q = { eq: () => q, gte: () => q, order: () => q, limit: async () => ({ data: existing, error: null }) };
        return q;
      },
      insert: async (row: unknown) => { calls.push({ op: 'insert', row }); return { error: null }; },
      update: (row: unknown) => ({ eq: async (_c: string, id: string) => { calls.push({ op: 'update', row, id }); return { error: null }; } }),
    }),
  };
  return { db, calls };
}

describe('saveLead', () => {
  const lead = { source: 'waitlist_womens', status: 'waitlist', name: 'مشغل ريم', phone: '0551234567', city: 'جدة', interest: 'abayas', business_type: 'womens' } as const;

  it('a new phone: a new row, with the privacy policy agreed to', async () => {
    const { db, calls } = fakeDb();
    const id = await saveLead(db as never, lead, '2026-11-23-draft', new Date('2026-12-06T12:00:00Z'), () => 'new-id');
    expect(calls).toEqual([{ op: 'insert', row: { id: 'new-id', ...lead, privacy_version: '2026-11-23-draft' } }]);
    expect(id).toBe('new-id');
  });

  it('the same phone on the same form within 24 hours updates its row', async () => {
    const { db, calls } = fakeDb([{ id: 'l1' }]);
    expect(await saveLead(db as never, { ...lead, city: 'مكة' }, 'v', new Date('2026-12-06T12:00:00Z'))).toBe('l1');
    expect(calls).toHaveLength(1);
    expect(calls[0]).toMatchObject({ op: 'update', id: 'l1', row: { city: 'مكة', updated_at: '2026-12-06T12:00:00.000Z' } });
  });
});
