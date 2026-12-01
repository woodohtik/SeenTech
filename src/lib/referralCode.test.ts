// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  captureReferralCode, getPendingReferralCode, clearPendingReferralCode, normalizeReferralCode,
  REFERRAL_STORAGE_KEY, REFERRAL_MAX_AGE_DAYS,
} from './referralCode';

// seen-referral-program-fix-unify-task.md, phase 1: the referral code is kept
// from the moment the link is opened (30 days, the first one wins), so the
// landing page's buttons, Google sign-up and browsing first all keep it.
afterEach(() => { clearPendingReferralCode(); localStorage.clear(); vi.useRealTimers(); });

describe('normalizeReferralCode', () => {
  it('a shop or partner code, any case, comes out upper-case', () => {
    expect(normalizeReferralCode('s4d5f40')).toBe('S4D5F40');
    expect(normalizeReferralCode(' P13672C ')).toBe('P13672C');
  });
  it('anything else is not a code', () => {
    for (const bad of ['', null, 'X123456', 'S12345', 'S1234567', 'S12345G', '<script>']) {
      expect(normalizeReferralCode(bad)).toBeNull();
    }
  });
});

describe('capture and read back', () => {
  it('kept from the link and read back', () => {
    expect(captureReferralCode('?ref=s4d5f40&utm=x')).toBe('S4D5F40');
    expect(getPendingReferralCode()).toBe('S4D5F40');
  });
  it('a link without a code or with a bad one keeps nothing', () => {
    captureReferralCode('?ref=nothing');
    captureReferralCode('?view=register');
    expect(getPendingReferralCode()).toBeNull();
  });
  it('the first code wins over a later one', () => {
    captureReferralCode('?ref=S4D5F40');
    captureReferralCode('?ref=P13672C');
    expect(getPendingReferralCode()).toBe('S4D5F40');
  });
  it('after 30 days it is gone, and a new code may take its place', () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-12-01T10:00:00Z'));
    captureReferralCode('?ref=S4D5F40');
    vi.setSystemTime(new Date(Date.parse('2026-12-01T10:00:00Z') + (REFERRAL_MAX_AGE_DAYS * 86_400_000) - 1000));
    expect(getPendingReferralCode()).toBe('S4D5F40');
    vi.setSystemTime(new Date(Date.parse('2026-12-01T10:00:00Z') + (REFERRAL_MAX_AGE_DAYS * 86_400_000) + 1000));
    expect(getPendingReferralCode()).toBeNull();
    captureReferralCode('?ref=P13672C');
    expect(getPendingReferralCode()).toBe('P13672C');
  });
  it('cleared after it is recorded', () => {
    captureReferralCode('?ref=S4D5F40');
    clearPendingReferralCode();
    expect(getPendingReferralCode()).toBeNull();
  });
  it('a broken stored value reads as nothing', () => {
    localStorage.setItem(REFERRAL_STORAGE_KEY, '{not json');
    expect(getPendingReferralCode()).toBeNull();
    localStorage.setItem(REFERRAL_STORAGE_KEY, JSON.stringify({ code: 'evil', at: Date.now() }));
    expect(getPendingReferralCode()).toBeNull();
  });
  it('storage that throws (a private window) never breaks the page', () => {
    const spy = vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => { throw new Error('denied'); });
    const spy2 = vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => { throw new Error('denied'); });
    expect(() => captureReferralCode('?ref=S4D5F40')).not.toThrow();
    // Kept for this page at least (the sign-up that follows it).
    expect(getPendingReferralCode()).toBe('S4D5F40');
    expect(() => clearPendingReferralCode()).not.toThrow();
    expect(getPendingReferralCode()).toBeNull();
    spy.mockRestore(); spy2.mockRestore();
  });
});
