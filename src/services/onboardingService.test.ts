import { beforeEach, describe, expect, it, vi } from 'vitest';

const rpc = vi.fn();
vi.mock('../lib/supabase/client', () => ({ supabase: { rpc: (...a: unknown[]) => rpc(...a) } }));

import { completeOnboarding, onboardingPayload, vatNumberMissing } from './onboardingService';

const form = {
  shopName: '  محل الفحص ', phone: '0500016001', address: 'شارع العليا 12', city: ' الرياض ', country: 'KSA',
  taxStatus: 'registered' as const, taxNumber: ' 300000000000003 ', inventoryStrategy: 'decentralized' as const,
  defaultLayout: 'sidebar' as const, logoUrl: '', vertical: 'mens_tailoring',
};

// seen-full-live-audit-2026-12-02-task.md: H1 point 6, M1, M2.
describe('the setup screen saves in one call', () => {
  beforeEach(() => rpc.mockReset());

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
  });

  it('M1: registered for VAT without a 15-digit number is missing its number', () => {
    expect(vatNumberMissing({ taxStatus: 'registered', taxNumber: '' })).toBe(true);
    expect(vatNumberMissing({ taxStatus: 'registered', taxNumber: '12345' })).toBe(true);
    expect(vatNumberMissing({ taxStatus: 'registered', taxNumber: '300000000000003' })).toBe(false);
    expect(vatNumberMissing({ taxStatus: 'unregistered', taxNumber: '' })).toBe(false);
  });
});
