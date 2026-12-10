import { describe, expect, it } from 'vitest';
import { mfaGateState, parseOwnSettings } from './platformSettings';

describe('the platform account settings, read once', () => {
  it('a temporary password for this account, and the 2FA date', () => {
    const rows = [
      { key: 'temp_passwords', value: { 'u-1': true, 'u-2': false } },
      { key: 'mfa_required_from', value: '2026-12-17T10:00:00+00:00' },
    ];
    expect(parseOwnSettings(rows, 'u-1')).toEqual({ mustChangePassword: true, mfaRequiredFrom: new Date('2026-12-17T10:00:00Z') });
    expect(parseOwnSettings(rows, 'u-2').mustChangePassword).toBe(false);
  });

  it('nothing read: no temporary password and no date', () => {
    expect(parseOwnSettings([], 'u-1')).toEqual({ mustChangePassword: false, mfaRequiredFrom: null });
    expect(parseOwnSettings([{ key: 'mfa_required_from', value: 'not a date' }], 'u-1').mfaRequiredFrom).toBeNull();
  });
});

describe('two-step verification: a banner, then required after the date', () => {
  const from = new Date('2026-12-17T10:00:00Z');
  it('an account with 2FA sees nothing', () => {
    expect(mfaGateState({ hasMfa: true, requiredFrom: from, now: new Date('2027-01-01T00:00:00Z') })).toBe('ok');
  });
  it('without 2FA: the banner until the date', () => {
    expect(mfaGateState({ hasMfa: false, requiredFrom: from, now: new Date('2026-12-11T00:00:00Z') })).toBe('banner');
    expect(mfaGateState({ hasMfa: false, requiredFrom: null, now: new Date('2026-12-11T00:00:00Z') })).toBe('banner');
  });
  it('without 2FA, from the date: required', () => {
    expect(mfaGateState({ hasMfa: false, requiredFrom: from, now: from })).toBe('required');
    expect(mfaGateState({ hasMfa: false, requiredFrom: from, now: new Date('2026-12-18T00:00:00Z') })).toBe('required');
  });
  it('not known yet: nothing', () => {
    expect(mfaGateState({ hasMfa: null, requiredFrom: from, now: new Date('2026-12-18T00:00:00Z') })).toBe('ok');
  });
});
