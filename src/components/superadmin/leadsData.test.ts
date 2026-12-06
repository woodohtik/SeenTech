import { describe, expect, it, vi } from 'vitest';

vi.mock('../../lib/supabase/client', () => ({ supabase: {} }));
import { groupBySource, isNewLead, shownStatus, type Lead } from './leadsData';

const lead = (id: string, source: string | null, status: string | null, created_at: string): Lead =>
  ({ id, name: id, phone: '0551234567', business_type: null, source, status, city: null, interest: null, created_at });

describe('leads inbox', () => {
  it('groups by source: demo requests, then each waiting page, newest first', () => {
    const groups = groupBySource([
      lead('w1', 'waitlist_curtains', 'waitlist', '2026-12-01'),
      lead('d1', 'landing_demo', 'new', '2026-12-01'),
      lead('d2', 'landing_demo', 'new', '2026-12-03'),
      lead('o1', 'landing', 'new', '2026-12-02'),
      lead('w2', 'waitlist_womens', 'waitlist', '2026-12-02'),
    ]);
    expect(groups.map((g) => g.source)).toEqual(['landing_demo', 'waitlist_womens', 'waitlist_curtains', 'landing']);
    expect(groups[0].leads.map((l) => l.id)).toEqual(['d2', 'd1']);
  });

  it('a waitlist sign-up and a demo nobody followed up still count as new', () => {
    expect(['new', 'slg', 'waitlist', null].map((status) => isNewLead({ status }))).toEqual([true, true, true, true]);
    expect(isNewLead({ status: 'contacted' })).toBe(false);
    expect(shownStatus({ status: 'slg' })).toBe('new');
    expect(shownStatus({ status: 'closed' })).toBe('closed');
  });
});
