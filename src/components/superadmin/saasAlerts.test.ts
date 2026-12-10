import { describe, expect, it } from 'vitest';
import type { Tenant } from '../../types';
import { tenantAlerts } from './saasAlerts';

const t = (key: string, o?: Record<string, unknown>) => (o ? `${key} ${JSON.stringify(o)}` : key);
const now = new Date('2026-12-11T12:00:00Z');
const shop = (p: Partial<Tenant> & Record<string, unknown>) =>
  ({ id: 'x', name: 'محل', createdAt: '2026-01-01T00:00:00Z', status: 'active', ...p }) as unknown as Tenant;

describe("the platform bell: from each shop's real state", () => {
  it('a shop that joined in the last 3 days', () => {
    const a = tenantAlerts([shop({ id: 'n', name: 'جديد', createdAt: '2026-12-10T08:00:00Z', subscription_status: 'trial', trial_ends_at: '2026-12-24T08:00:00Z' })], [], now, t);
    expect(a.map((x) => x.id)).toEqual(['new-n']);
    expect(a[0].date).toBe('2026-12-10T08:00:00Z');
  });

  it('a trial ending within 3 days, dated at its end', () => {
    const a = tenantAlerts([shop({ id: 'tr', subscription_status: 'trial', trial_ends_at: '2026-12-13T12:00:00Z' })], [], now, t);
    expect(a.map((x) => x.id)).toEqual(['sub-tr']);
    expect(a[0].title).toBe('saas.notif_trial_expiring_title');
    expect(a[0].message).toContain('"days":2');
    expect(a[0].date).toBe('2026-12-13T12:00:00.000Z');
  });

  it('a paid plan ending within 7 days, with its plan name', () => {
    const a = tenantAlerts([shop({ id: 'p', planId: 'pro', subscription_status: 'active', is_trial: false, subscription_end_date: '2026-12-16T12:00:00Z' })],
      [{ id: 'pro', name: 'الاحترافية', price: 999 } as never], now, t);
    expect(a.map((x) => x.id)).toEqual(['sub-p']);
    expect(a[0].message).toContain('الاحترافية');
  });

  it('nothing for a far end, an ended trial, a test shop or a shop in the bin', () => {
    const a = tenantAlerts([
      shop({ id: 'far', subscription_status: 'trial', trial_ends_at: '2027-01-30T00:00:00Z' }),
      shop({ id: 'ended', subscription_status: 'locked', trial_ends_at: '2026-12-01T00:00:00Z' }),
      shop({ id: 'test', isTest: true, createdAt: '2026-12-10T08:00:00Z', subscription_status: 'trial', trial_ends_at: '2026-12-12T00:00:00Z' }),
      shop({ id: 'bin', trashedAt: '2026-12-09T00:00:00Z', createdAt: '2026-12-10T08:00:00Z' }),
    ], [], now, t);
    expect(a).toEqual([]);
  });
});
