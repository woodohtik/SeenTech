import { describe, expect, it, vi } from 'vitest';

vi.mock('../../lib/supabase/client', () => ({ supabase: {} }));

import { businessDaysSince, deletionAlerts, requestAlerts, PROOF_REVIEW_BUSINESS_DAYS } from './founderDutyAlerts';

// seen-legal-final-decisions-2026-12-07.md, phase 2 items 2 and 4.
const t = (key: string, o?: Record<string, unknown>) => `${key}${o ? ':' + JSON.stringify({ ...o, defaultValue: undefined }) : ''}`;
// Riyadh is UTC+3 all year. 2026-12-06 is a Sunday.
const at = (iso: string) => new Date(iso + '+03:00');

describe('business days (Sunday to Thursday, Riyadh)', () => {
  it('counts the working days after the day of sending', () => {
    expect(businessDaysSince(at('2026-12-06T10:00:00'), at('2026-12-06T23:00:00'))).toBe(0);
    expect(businessDaysSince(at('2026-12-06T10:00:00'), at('2026-12-07T09:00:00'))).toBe(1);
    expect(businessDaysSince(at('2026-12-06T10:00:00'), at('2026-12-09T09:00:00'))).toBe(3);
  });

  it('Friday and Saturday do not count', () => {
    // Sent on Thursday 10 December: Sunday is the first working day after it.
    expect(businessDaysSince(at('2026-12-10T10:00:00'), at('2026-12-12T23:00:00'))).toBe(0);
    expect(businessDaysSince(at('2026-12-10T10:00:00'), at('2026-12-13T08:00:00'))).toBe(1);
    expect(businessDaysSince(at('2026-12-10T10:00:00'), at('2026-12-15T08:00:00'))).toBe(3);
  });

  it('the day is Riyadh\'s, not the browser\'s or UTC\'s', () => {
    // 22:30 UTC on Sunday is already Monday in Riyadh.
    expect(businessDaysSince(new Date('2026-12-06T10:00:00Z'), new Date('2026-12-06T22:30:00Z'))).toBe(1);
  });
});

describe('a transfer proof that waits too long', () => {
  const req = (id: string, created: string, proof: string | null = 'p') => ({ id, tenant_name: 'Shop', plan_name: 'Plan', created_at: at(created).toISOString(), proof_url: proof });

  it('the limit is two business days', () => {
    expect(PROOF_REVIEW_BUSINESS_DAYS).toBe(2);
  });

  it('a new request is announced as before, with no lateness alert inside the two days', () => {
    const alerts = requestAlerts([req('a', '2026-12-06T10:00:00')], at('2026-12-08T18:00:00'), t);
    expect(alerts.map((a) => a.type)).toEqual(['subscription_request']);
    expect(alerts[0].id).toBe('subreq-a');
  });

  it('past two business days without a review: a second alert, its own, so reading the first does not hide it', () => {
    const alerts = requestAlerts([req('a', '2026-12-06T10:00:00')], at('2026-12-09T08:00:00'), t);
    expect(alerts.map((a) => a.type)).toEqual(['subscription_request', 'proof_overdue']);
    expect(alerts[1].id).toBe('proof-overdue-a');
    expect(alerts[1].message).toContain('"days":3');
  });

  it('a weekend in between does not make a proof late', () => {
    const alerts = requestAlerts([req('a', '2026-12-10T10:00:00')], at('2026-12-14T08:00:00'), t);
    expect(alerts.map((a) => a.type)).toEqual(['subscription_request']);
  });

  it('a request with no proof attached has nothing waiting for review', () => {
    const alerts = requestAlerts([req('a', '2026-12-01T10:00:00', null)], at('2026-12-09T08:00:00'), t);
    expect(alerts.map((a) => a.type)).toEqual(['subscription_request']);
  });
});

describe('shops due for deletion', () => {
  const row = (id: string, isDue: boolean, days: number) => ({ tenant_id: id, name: 'Shop', is_due: isDue, days_to_deadline: days, data_kept_until: '2026-12-01T00:00:00Z', delete_by: '2026-12-31T00:00:00Z' });

  it('a locked shop inside its 90 days raises nothing', () => {
    expect(deletionAlerts([row('a', false, 80)], t)).toEqual([]);
  });

  it('a due shop is announced, with the days left to the end of the 30', () => {
    const [alert] = deletionAlerts([row('a', true, 25)], t);
    expect(alert.type).toBe('shop_deletion_due');
    expect(alert.id).toBe('shopdel-a-due');
    expect(alert.message).toContain('"days":25');
  });

  it('close to the end of the 30 days it is announced again, even if the first alert was read', () => {
    expect(deletionAlerts([row('a', true, 10)], t)[0].id).toBe('shopdel-a-soon');
    expect(deletionAlerts([row('a', true, 11)], t)[0].id).toBe('shopdel-a-due');
  });

  it('and again once the 30 days have passed', () => {
    const [alert] = deletionAlerts([row('a', true, -2)], t);
    expect(alert.id).toBe('shopdel-a-late');
    expect(alert.title).toContain('late');
  });
});
