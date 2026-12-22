import { beforeEach, describe, expect, it, vi } from 'vitest';

const rpc = vi.fn();
const staffRow = vi.fn();
const staffQuery = { select: () => staffQuery, eq: (k: string, v: string) => { staffQuery.where[k] = v; return staffQuery; }, maybeSingle: () => staffRow(staffQuery.where), where: {} as Record<string, string> };
vi.mock('../lib/supabase/client', () => ({ supabase: { rpc: (...a: unknown[]) => rpc(...a), from: (t: string) => (t === 'staff' ? staffQuery : null) } }));
const logEmployeeAction = vi.fn();
vi.mock('./employeeAuditService', () => ({ logEmployeeAction: (...a: unknown[]) => logEmployeeAction(...a) }));

const celebrate = vi.fn(async (..._a: unknown[]) => null);
vi.mock('../components/celebrate/celebrate', () => ({ celebrate: (...a: unknown[]) => celebrate(...a) }));

import { completeOnboarding, logSetupDone, onboardingPayload, vatNumberMissing } from './onboardingService';

const form = {
  shopName: '  محل الفحص ', phone: '0500016001', address: 'شارع العليا 12', city: ' الرياض ', country: 'KSA',
  taxStatus: 'registered' as const, taxNumber: ' 300000000000003 ', inventoryStrategy: 'decentralized' as const,
  defaultLayout: 'sidebar' as const, logoUrl: '', vertical: 'mens_tailoring',
};

// seen-full-live-audit-2026-12-02-task.md: H1 point 6, M1, M2.
describe('the setup screen saves in one call', () => {
  beforeEach(() => { rpc.mockReset(); celebrate.mockClear(); });

  it('sends the whole setup to public.complete_onboarding and returns the shop', async () => {
    rpc.mockResolvedValue({ data: 'shop-1', error: null });
    expect(await completeOnboarding(form, 'الفرع الرئيسي')).toBe('shop-1');
    expect(rpc).toHaveBeenCalledTimes(1);
    expect(rpc).toHaveBeenCalledWith('complete_onboarding', { p: onboardingPayload(form, 'الفرع الرئيسي') });
  });

  it('M2: the city goes with it; the phone in its saved form; the texts trimmed', () => {
    const p = onboardingPayload(form, 'الفرع الرئيسي');
    expect(p.city).toBe('الرياض');
    expect(p.shopName).toBe('محل الفحص');
    expect(p.taxNumber).toBe('300000000000003');
    expect(p.phone).toBe('+966500016001');
    expect(p.mainBranchName).toBe('الفرع الرئيسي');
  });

  it('a failed save throws the database error as it is (its code kept for the message)', async () => {
    rpc.mockResolvedValue({ data: null, error: { code: '23505', message: 'duplicate key value' } });
    await expect(completeOnboarding(form, 'x')).rejects.toMatchObject({ code: '23505' });
    expect(celebrate).not.toHaveBeenCalled();
  });

  it('saved: «حسابك جاهز» asked (seen-first-time-celebrations-task.md); the server says if it is the first time', async () => {
    rpc.mockResolvedValue({ data: 'shop-1', error: null });
    await completeOnboarding(form, 'x');
    expect(celebrate).toHaveBeenCalledWith('setup_done');
  });

  it('M1: registered for VAT without a 15-digit number is missing its number', () => {
    expect(vatNumberMissing({ taxStatus: 'registered', taxNumber: '' })).toBe(true);
    expect(vatNumberMissing({ taxStatus: 'registered', taxNumber: '12345' })).toBe(true);
    expect(vatNumberMissing({ taxStatus: 'registered', taxNumber: '300000000000003' })).toBe(false);
    expect(vatNumberMissing({ taxStatus: 'unregistered', taxNumber: '' })).toBe(false);
  });
});

// seen-customer-videos-task.md: a new shop's first log line was refused (409, employee_activity_logs_staff_id_fkey):
// it went in under the login's id, and staff_id is the staff row's.
describe('the setup is logged under the owner\'s staff row', () => {
  beforeEach(() => { staffRow.mockReset(); logEmployeeAction.mockReset(); staffQuery.where = {}; });

  it('finds the owner the setup made in this shop, and logs under that row, not the login', async () => {
    staffRow.mockResolvedValue({ data: { id: 'staff-9' }, error: null });
    await logSetupDone('shop-1', 'login-1', 'محل الفحص', 'تم الإعداد');
    expect(staffQuery.where).toEqual({ tenant_id: 'shop-1', uid: 'login-1' });
    expect(logEmployeeAction).toHaveBeenCalledWith('shop-1', 'staff-9', 'محل الفحص', 'security', 'تم الإعداد');
  });

  it('no row found: nothing is sent (a refused insert is no log either)', async () => {
    staffRow.mockResolvedValue({ data: null, error: null });
    await logSetupDone('shop-1', 'login-1', 'محل الفحص', 'تم الإعداد');
    expect(logEmployeeAction).not.toHaveBeenCalled();
  });
});
