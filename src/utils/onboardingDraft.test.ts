// @vitest-environment jsdom
import { beforeEach, describe, expect, it } from 'vitest';
import { clearOnboardingDraft, readOnboardingDraft, writeOnboardingDraft } from './onboardingDraft';

// seen-full-live-audit-2026-12-02-task.md, M4: refreshing the setup screen
// wiped everything typed and went back to the first step.
describe('the setup screen keeps a draft on this device', () => {
  beforeEach(() => localStorage.clear());

  it('what was typed and the step come back after a refresh', () => {
    writeOnboardingDraft('user-1', { shopName: 'محل الفحص', city: 'الرياض', taxNumber: '300000000000003' }, 2);
    expect(readOnboardingDraft('user-1')).toEqual({
      values: { shopName: 'محل الفحص', city: 'الرياض', taxNumber: '300000000000003' }, step: 2,
    });
  });

  it('one account never gets another account\'s draft', () => {
    writeOnboardingDraft('user-1', { shopName: 'محل الفحص' }, 3);
    expect(readOnboardingDraft('user-2')).toBeNull();
  });

  it('the PIN and the generated customer number are not kept', () => {
    writeOnboardingDraft('user-1', { shopName: 'x', pin: '1234', customerId: 'SN-123456' }, 1);
    expect(readOnboardingDraft('user-1')!.values).toEqual({ shopName: 'x' });
    expect(localStorage.getItem('seen.onboarding.draft.user-1')).not.toContain('1234');
  });

  it('a finished setup leaves no draft', () => {
    writeOnboardingDraft('user-1', { shopName: 'x' }, 2);
    clearOnboardingDraft('user-1');
    expect(readOnboardingDraft('user-1')).toBeNull();
  });

  it('a broken or foreign value is ignored, and a wrong step falls back to the first', () => {
    localStorage.setItem('seen.onboarding.draft.user-1', '{not json');
    expect(readOnboardingDraft('user-1')).toBeNull();
    localStorage.setItem('seen.onboarding.draft.user-1', JSON.stringify({ values: { shopName: 'x' }, step: 9 }));
    expect(readOnboardingDraft('user-1')).toEqual({ values: { shopName: 'x' }, step: 1 });
    localStorage.setItem('seen.onboarding.draft.user-1', JSON.stringify(['x']));
    expect(readOnboardingDraft('user-1')).toBeNull();
  });

  it('no account, no draft', () => {
    writeOnboardingDraft(undefined, { shopName: 'x' }, 1);
    expect(localStorage.length).toBe(0);
    expect(readOnboardingDraft(undefined)).toBeNull();
  });
});
