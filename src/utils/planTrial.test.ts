import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { isTrialPlanId } from './planTrial';

// seen-live-audit-round2-2026-12-02-task.md, T4: «الباقة المجانية – مجاناً – اشتراك
// نشط» under a header saying «تجربة: متبقي 13 يوم», and «الرسوم شاملة ضريبة
// القيمة المضافة 15%» on a free plan.
describe('the free plan is the trial, in the header and on the subscription page alike', () => {
  it('free, empty or a trial plan id', () => {
    expect(isTrialPlanId('free')).toBe(true);
    expect(isTrialPlanId(null)).toBe(true);
    expect(isTrialPlanId('')).toBe(true);
    expect(isTrialPlanId('pro_trial')).toBe(true);
    expect(isTrialPlanId('basic')).toBe(false);
  });
  it('the header and the subscription page use it; no VAT line or «SAR» on a free plan', () => {
    expect(readFileSync('src/components/Header.tsx', 'utf8')).toContain('isTrialPlanId(tenant.planId)');
    const page = readFileSync('src/components/BillingSettings.tsx', 'utf8');
    expect(page).toContain('isTrialPlanId(tenant?.plan_id)');
    expect(page).toMatch(/currentPlan\?\.price > 0 && <p[^\n]*vat_included_hint/);
    expect(page).not.toContain('SAR`');
  });
});
