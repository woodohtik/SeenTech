import { describe, expect, it } from 'vitest';
import { isAcceptablePassword, passwordStrength } from './passwordRules';

// seen-referral-program-fix-unify-task.md, phase 4: the partner's password
// follows the shop owner's rule (8+, letters and digits -- the auth server's
// own), one place for both.
describe('passwordRules', () => {
  it('8 or more, with a letter and a digit', () => {
    expect(isAcceptablePassword('abc12345')).toBe(true);
    expect(isAcceptablePassword('كلمةسر12')).toBe(true);
    expect(isAcceptablePassword('abc1234')).toBe(false);
    expect(isAcceptablePassword('abcdefgh')).toBe(false);
    expect(isAcceptablePassword('12345678')).toBe(false);
  });
  it('the strength: length, a capital, a digit, a symbol', () => {
    expect(passwordStrength('')).toBe(0);
    expect(passwordStrength('abcdefgh')).toBe(1);
    expect(passwordStrength('Abcdefg1')).toBe(3);
    expect(passwordStrength('Abcdef1!')).toBe(4);
  });
});
